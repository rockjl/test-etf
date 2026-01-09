use std::collections::HashMap;

use anchor_lang::prelude::*;
use anchor_spl::{associated_token::get_associated_token_address, token::{Mint, MintTo, TokenAccount, Transfer, mint_to, transfer}};

use crate::{instructions_args::{EtfTokenTransaction, RECEIVER_ADDRESS}, states::{EtfToken, TokenMintError}};

const ETF_TO_SOL_RATE: u64 = 10_000_000; // 0.01 SOL (以lamports为单位)

pub fn _etf_token_mint<'info>(
    ctx: Context<'_, '_, 'info, 'info, EtfTokenTransaction<'info>>,
    etf_full_units: u64,
) -> Result<()> {
    let etf_decimals = ctx.accounts.etf_token_mint_account.decimals;
    let etf_amount = etf_full_units
        .checked_mul(10u64.pow(etf_decimals as u32))
        .ok_or(ProgramError::InvalidArgument)?;
    
    // ==== 第二步：计算应付SOL（不含手续费） ====
    let sol_amount_before_fee = etf_full_units
        .checked_mul(ETF_TO_SOL_RATE)
        .ok_or(ProgramError::InvalidArgument)?;
    
    msg!("【关键信息】");
    msg!("用户购买: {} 个完整ETF", etf_full_units);
    msg!("应付SOL: {} lamports ({} SOL)", 
        sol_amount_before_fee, 
        sol_amount_before_fee as f64 / 1_000_000_000.0
    );
    
    // ==== 第三步：添加详细日志查看实际扣款 ====
    let user_balance_before = ctx.accounts.authority.lamports();
    msg!("用户转账前余额: {} lamports ({} SOL)", 
        user_balance_before, 
        user_balance_before as f64 / 1_000_000_000.0
    );

    msg!("用户应支付SOL到: {}", RECEIVER_ADDRESS);
    let transfer_instruction = anchor_lang::system_program::Transfer {
        from: ctx.accounts.authority.to_account_info(),
        to: ctx.accounts.receiver_account.to_account_info(),
    };
    anchor_lang::system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            transfer_instruction,
        ),
        sol_amount_before_fee,
    )?;

    // 2. 为ETF的每个基础代币ATA金库铸造代币（模拟从DEX购买）
    // 每个基础代币需要：Mint账户、Mint权限、ETF PDA的ATA账户
    // 假设 remaining_accounts 顺序为：[mint1, mint_authority1, ata1, mint2, mint_authority2, ata2, ...]
    
    let num_assets = ctx.accounts.etf_token_info.assets.len();
    // 每个基础代币需要3个账户
    let required_accounts = num_assets * 3;
    
    if ctx.remaining_accounts.len() < required_accounts {
        msg!("错误：剩余账户数量不足。需要 {} 个，传入 {} 个。",
            required_accounts, ctx.remaining_accounts.len());
        return Err(ProgramError::NotEnoughAccountKeys.into());
    }

    let mut account_index = 0;
    
    for asset in &ctx.accounts.etf_token_info.assets {
        let mint_account_info = &ctx.remaining_accounts[account_index];
        let mint_authority_info = &ctx.remaining_accounts[account_index + 1];
        let etf_ata_info = &ctx.remaining_accounts[account_index + 2];
        account_index += 3;
        
        // 验证Mint地址
        if mint_account_info.key() != asset.asset {
            msg!("错误: Mint账户地址不匹配");
            return Err(ProgramError::InvalidArgument.into());
        }
        
        // 验证ETF PDA的ATA地址（应与第二步创建的一致）
        let expected_etf_ata = anchor_spl::associated_token::get_associated_token_address(
            &ctx.accounts.etf_token_info.key(),
            &asset.asset,
        );
        
        if etf_ata_info.key() != expected_etf_ata {
            msg!("错误: ETF ATA地址不匹配。预期: {}, 实际: {}",
                expected_etf_ata, etf_ata_info.key());
            return Err(ProgramError::InvalidArgument.into());
        }
        
        let base_mint: Account<Mint> = Account::try_from(mint_account_info)?;
        let base_decimals = base_mint.decimals;
        let weight_percentage = asset.weight as f64 / 100.0;
        let base_token_amount = ((etf_amount as f64) * weight_percentage) as u64;
        
        if base_token_amount > 0 {
            msg!("向ETF金库铸造 {} 个基础代币 {}", base_token_amount, asset.asset);
            
            // 向ETF的ATA金库铸造基础代币（模拟从DEX购买）
            mint_to(
                CpiContext::new(
                    ctx.accounts.token_program.to_account_info(),
                    MintTo {
                        mint: mint_account_info.clone(),
                        to: etf_ata_info.clone(),
                        authority: mint_authority_info.clone(),
                    },
                ),
                base_token_amount,
            )?;
        }
    }
    
    // 3. 向用户铸造并发放ETF代币
    msg!("向用户铸造 {} 个ETF代币", etf_amount);
    
    let binding = ctx.accounts.etf_token_mint_account.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        EtfToken::SEED_PREFIX.as_bytes(),
        binding.as_ref(),
        &[ctx.bumps.etf_token_info],
    ]];

    mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.etf_token_mint_account.to_account_info(),
                to: ctx.accounts.etf_token_ata.to_account_info(),
                authority: ctx.accounts.etf_token_info.to_account_info(),
            },
            signer_seeds,
        ),
        etf_amount,
    )?;

    msg!("✅ ETF申购成功！");
    msg!("用户获得 {} 个ETF代币", etf_amount);
    msg!("ETF金库已补充对应权重的基础代币");
    
    Ok(())
}
