use std::collections::HashMap;

use anchor_lang::prelude::*;
use anchor_spl::{associated_token::get_associated_token_address, metadata::mpl_token_metadata::accounts, token::{Burn, Transfer, burn, transfer}};

use crate::{instructions_args::EtfTokenTransaction, states::{EtfToken, TokenMintError, CustomError}};

const ETF_TO_SOL_RATE: u64 = 10_000_000; // 0.01 SOL (以lamports为单位)

pub fn _etf_token_burn<'info>(
    ctx: Context<'_, '_, 'info, 'info, EtfTokenTransaction<'info>>,
    etf_full_units_to_redeem: u64,
) -> Result<()> {
    let etf_decimals = ctx.accounts.etf_token_mint_account.decimals;
    let etf_amount_to_burn = etf_full_units_to_redeem
        .checked_mul(10u64.pow(etf_decimals.into()))
        .ok_or(ProgramError::InvalidArgument)?;

    msg!("赎回完整单位数: {}", etf_full_units_to_redeem);
    msg!("实际销毁ETF代币数量: {}", etf_amount_to_burn);

    let user_balance = ctx.accounts.etf_token_ata.amount;
    if user_balance < etf_amount_to_burn {
        return Err(CustomError(format!(
            "余额不足。用户余额: {}, 尝试赎回: {}, 差额: {}",
            user_balance,
            etf_amount_to_burn,
            etf_amount_to_burn.saturating_sub(user_balance)
        )).into());
    }

    let sol_to_refund_lamports = etf_full_units_to_redeem
        .checked_mul(ETF_TO_SOL_RATE)
        .ok_or(ProgramError::InvalidArgument)?;

    msg!("应返还SOL: {} lamports ({} SOL)", 
         sol_to_refund_lamports, 
         sol_to_refund_lamports as f64 / 1_000_000_000.0
    );

    let num_assets = ctx.accounts.etf_token_info.assets.len();
    let required_accounts = num_assets * 3;

    if ctx.remaining_accounts.len() < required_accounts {
        msg!("缺少必要的账户");
        return Err(ProgramError::NotEnoughAccountKeys.into());
    }

    let etf_pda_key = ctx.accounts.etf_token_info.key();
    let mut account_index = 0;

    let etf_token_mint_key = ctx.accounts.etf_token_mint_account.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        EtfToken::SEED_PREFIX.as_bytes(),
        etf_token_mint_key.as_ref(),
        &[ctx.bumps.etf_token_info],
    ]];

    for asset in &ctx.accounts.etf_token_info.assets {
        let mint_info = &ctx.remaining_accounts[account_index];
        let mint_authority_info = &ctx.remaining_accounts[account_index + 1];
        let etf_ata_info = &ctx.remaining_accounts[account_index + 2];
        account_index += 3;

        if mint_info.key() != asset.asset {
            msg!("资产 {} 与ETF资产不匹配", asset.asset);
            return Err(ProgramError::InvalidArgument.into());
        }
        
        let expected_etf_ata = get_associated_token_address(
            &etf_pda_key, 
            &asset.asset);
        if etf_ata_info.key() != expected_etf_ata {
            msg!("错误: ETF ATA地址不匹配。预期: {}, 实际: {}",
                expected_etf_ata, etf_ata_info.key());
            return Err(ProgramError::InvalidArgument.into());
        }

        let weight_fraction = asset.weight as f64 / 100.0;
        let base_token_amount_to_burn = ((etf_amount_to_burn as f64) * weight_fraction) as u64;
        if base_token_amount_to_burn > 0 {
            msg!("模拟DEX卖出");
            let burn_ctx = CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Burn {
                    mint: mint_info.to_account_info(),
                    from: etf_ata_info.to_account_info(),
                    authority: ctx.accounts.etf_token_info.to_account_info(),
                },
                signer_seeds
            );
            burn(burn_ctx, base_token_amount_to_burn)?;
        }
    }

    msg!("向用户返还SOL: {} lamports", sol_to_refund_lamports);
    let transfer_instruction = anchor_lang::system_program::Transfer {
        from: ctx.accounts.receiver_account.to_account_info(),
        to: ctx.accounts.authority.to_account_info(),
    };
    anchor_lang::system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            transfer_instruction,
        ), 
        sol_to_refund_lamports
    )?;
    
    msg!("销毁用户持有的 {} 个ETF代币", etf_amount_to_burn);
    burn(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.etf_token_mint_account.to_account_info(),
                from: ctx.accounts.etf_token_ata.to_account_info(),
                authority: ctx.accounts.authority.to_account_info(),
            }
        ),
        etf_amount_to_burn
    )?;

    msg!("✅ ETF赎回成功！基础代币已销毁（模拟卖出），SOL已返还给用户。");
    Ok(())
}
