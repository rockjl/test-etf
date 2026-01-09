use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::{AssociatedToken, Create, get_associated_token_address},
    token::{mint_to, Mint, MintTo, Token, TokenAccount},
};

#[account]
pub struct PrepareUserAtaArgs {
    pub base_mints: Vec<Pubkey>, 
}

pub fn _prepare_user_ata<'info>(
    ctx: Context<'_, '_, 'info, 'info, PrepareUserAta<'info>>,
    args: PrepareUserAtaArgs,
) -> Result<()> {
    msg!("Preparing user ATA accounts and minting tokens...");
    
    let user = ctx.accounts.authority.key();
    let mints_len = args.base_mints.len();
    
    if ctx.remaining_accounts.len() < ((mints_len * 2)) {
        msg!("Error: Not enough remaining accounts. Need {}, got {}", 
            mints_len * 2, ctx.remaining_accounts.len());
        return Err(ProgramError::NotEnoughAccountKeys.into());
    }
    
    // 处理每个基础代币
    for i in 0..mints_len {
        
        let base_mint_info = &ctx.remaining_accounts[i * 2];
        let base_ata_info = &ctx.remaining_accounts[i * 2 + 1];

        let current_base_mint = args.base_mints[i];
        if base_mint_info.key() != current_base_mint {
            msg!("Error: Base mint account mismatch at index {}. Expected: {}, Got: {}", 
                i, current_base_mint, base_mint_info.key());
            return Err(ProgramError::InvalidArgument.into());
        }
        
        let expected_base_ata = get_associated_token_address(&user, &current_base_mint);
        if base_ata_info.key() != expected_base_ata {
            msg!("Error: Base ATA address mismatch for mint {}. Expected: {}, Got: {}", 
                current_base_mint, expected_base_ata, base_ata_info.key());
            return Err(ProgramError::InvalidArgument.into());
        }
        
        if base_ata_info.data_is_empty() {
            msg!("Creating user ATA for mint {}: {}", current_base_mint, base_ata_info.key());
            
            // 创建ATA账户
            let cpi_accounts = Create {
                payer: ctx.accounts.authority.to_account_info(),
                associated_token: base_ata_info.clone(),
                authority: ctx.accounts.authority.to_account_info(),
                mint: base_mint_info.clone(),
                system_program: ctx.accounts.system_program.to_account_info(),
                token_program: ctx.accounts.token_program.to_account_info(),
            };
            
            let cpi_program = ctx.accounts.associated_token_program.to_account_info();
            anchor_spl::associated_token::create(CpiContext::new(cpi_program, cpi_accounts))?;
        }
        
    }
    
    msg!("✅ 所有ATA账户创建完毕 (1个ETF ATA + {}个基础ATA)", mints_len);
    msg!("User ATA preparation completed!");
    Ok(())
}

#[derive(Accounts)]
pub struct PrepareUserAta<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}