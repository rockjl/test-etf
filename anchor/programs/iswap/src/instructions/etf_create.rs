use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::{AssociatedToken, spl_associated_token_account::{instruction::create_associated_token_account, solana_program::stake::state::Meta}}, 
    metadata::{
        CreateMetadataAccountsV3, 
        Metadata, 
        create_metadata_accounts_v3, 
        mpl_token_metadata::types::DataV2
    }, 
    token::{Mint, Token, TokenAccount}
};

use crate::states::{EtfToken, EtfAsset};

#[account]
pub struct EtfTokenArgs {
    pub name: String,
    pub symbol: String,
    pub description: String,
    pub url: String,
    pub assets: Vec<EtfAsset>,
}

pub fn _etf_token_create<'info>(
    ctx: Context<'_, '_, 'info, 'info, EtfTokenCreate<'info>>,
    args: EtfTokenArgs
) -> Result<()> {
    // msg!("Received name: {}", args.name);
    // msg!("Received symbol: {}", args.symbol);
    // msg!("Received description: {}", args.description);
    // msg!("Received url: {}", args.url);
    // msg!("Received assets: {:?}", args.assets);
    // msg!("--------------------------");
    // msg!("Received etf_token_info: {}", ctx.accounts.etf_token_info.key());
    // msg!("Received metadata_account: {}", ctx.accounts.metadata_account.key());
    // msg!("Received etf_token_mint_account: {}", ctx.accounts.etf_token_mint_account.key());
    // msg!("Received etf_token_ata: {}", ctx.accounts.etf_token_ata.key());
    // msg!("Received authority: {}", ctx.accounts.authority.key());
    // msg!("Received rent: {}", ctx.accounts.rent.key());
    // msg!("Received token_metadata_program: {}", ctx.accounts.token_metadata_program.key());
    // msg!("Received token_program: {}", ctx.accounts.token_program.key());
    // msg!("Received associated_token_program: {}", ctx.accounts.associated_token_program.key());
    // msg!("Received system_program: {}", ctx.accounts.system_program.key());

    let m = ctx.accounts.etf_token_mint_account.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        EtfToken::SEED_PREFIX.as_bytes(),
        m.as_ref(),
        &[ctx.bumps.etf_token_info],
    ]];
    create_metadata_accounts_v3(
        CpiContext::new_with_signer(
            ctx.accounts.token_metadata_program.to_account_info(), 
            CreateMetadataAccountsV3 {
                metadata: ctx.accounts.metadata_account.to_account_info(),
                mint: ctx.accounts.etf_token_mint_account.to_account_info(),
                mint_authority: ctx.accounts.etf_token_info.to_account_info(),
                update_authority: ctx.accounts.etf_token_info.to_account_info(),
                payer: ctx.accounts.authority.to_account_info(),
                system_program: ctx.accounts.system_program.to_account_info(),
                rent: ctx.accounts.rent.to_account_info(),
            }, 
            signer_seeds
        ), 
        DataV2 {
            name: args.name.clone(),
            symbol: args.symbol.clone(),
            uri: args.url.clone(),
            creators: None,
            collection: None,
            uses: None,
            seller_fee_basis_points: 0,
        },
        false, 
        true, 
        None
    )?;
    msg!("ETF Token Created");

    //save ETF info
    let unix_timestamp = match Clock::get() {
        Ok(clock) => clock.unix_timestamp,
        Err(_) => {
            msg!("invalid clock!");
            0
        },
    };
    let etf_token = EtfToken {
        creator: ctx.accounts.authority.key(),
        mint_account: ctx.accounts.etf_token_mint_account.key(),
        descriptor: args.description.clone(),
        assets: args.assets.clone(),
        create_at: unix_timestamp,
    };

    ctx.accounts.etf_token_info.set_inner(etf_token);

    // create ETF PDA -- ATA
    msg!("Creating ATA accounts for ETF PDA...");
    let etf_token_info_key = ctx.accounts.etf_token_info.key();

    let required_accounts_count = args.assets.len() * 2;
    if ctx.remaining_accounts.len() < required_accounts_count {
        msg!("Error: Not enough remaining accounts. Need {} (mint+ata pairs), got {}", 
            required_accounts_count, ctx.remaining_accounts.len());
        return Err(ProgramError::NotEnoughAccountKeys.into());
    }

    for idx in 0..args.assets.len() {
        let mint_account_index = idx * 2;
        let ata_account_index = idx * 2 + 1;
        let mint_account_info = &ctx.remaining_accounts[mint_account_index];
        let ata_account_info = &ctx.remaining_accounts[ata_account_index];

        let expected_mint = args.assets[idx].asset;
        let expected_ata = anchor_spl::associated_token::get_associated_token_address(
            &etf_token_info_key,
            &expected_mint,
        );

        // 1. 验证Mint地址
        if mint_account_info.key() != expected_mint {
            msg!("Error: Mint account mismatch at index {}. Expected: {}, Got: {}", 
                idx, expected_mint, mint_account_info.key());
            return Err(ProgramError::InvalidArgument.into());
        }

        // 2. 关键修复：验证ATA地址是否正确
        if ata_account_info.key() != expected_ata {
            msg!("Error: ATA address mismatch. Expected: {}, Got: {}", 
                expected_ata, ata_account_info.key());
            return Err(ProgramError::InvalidArgument.into());
        }

        if ata_account_info.data_is_empty() {
            msg!("Creating ATA for ETF PDA to hold {} at: {}", expected_mint, ata_account_info.key());

            let etf_token_mint_account = ctx.accounts.etf_token_mint_account.key();                
            let signer_seeds: &[&[&[u8]]] = &[&[
                EtfToken::SEED_PREFIX.as_bytes(),
                etf_token_mint_account.as_ref(),
                &[ctx.bumps.etf_token_info],
            ]];

            let cpi_accounts = anchor_spl::associated_token::Create {
                payer: ctx.accounts.authority.to_account_info(),
                associated_token: ata_account_info.to_account_info(),
                authority: ctx.accounts.etf_token_info.to_account_info(),
                mint: mint_account_info.clone(),
                system_program: ctx.accounts.system_program.to_account_info(),
                token_program: ctx.accounts.token_program.to_account_info(),
            };

            let cpi_program = ctx.accounts.associated_token_program.to_account_info();
            let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer_seeds);
            anchor_spl::associated_token::create(cpi_ctx)?;

            msg!("ATA created successfully for mint: {}", expected_mint);
        } else {
            msg!("ATA already exists for mint {}: {}", expected_mint, expected_ata);
        }
    }

    msg!("Creating user's ETF ATA...");
    msg!("ETF creation completed successfully!");
    Ok(())
}

#[derive(Accounts)]
#[instruction(args: EtfTokenArgs)]
pub struct EtfTokenCreate<'info> {
    #[account(
        init_if_needed, 
        payer = authority, 
        space = 8 + EtfToken::INIT_SPACE,
        seeds = [
            EtfToken::SEED_PREFIX.as_bytes(),
            etf_token_mint_account.key().as_ref(),
        ],
        bump,
    )]
    pub etf_token_info: Account<'info, EtfToken>,

    ///CHECK: Validate address by deriving pda
    #[account(
        mut,
        seeds = [
            b"metadata",
            token_metadata_program.key().as_ref(),
            etf_token_mint_account.key().as_ref(),
        ],
        bump,
        seeds::program = token_metadata_program.key()
    )]
    pub metadata_account: UncheckedAccount<'info>,

    #[account(
        init_if_needed,
        payer = authority,
        seeds = [
            EtfToken::SEED_PREFIX.as_bytes(),
            args.symbol.as_bytes(),
        ],
        bump,
        mint::decimals = EtfToken::TOKEN_DECIMALS,
        mint::authority = etf_token_info.key(),
    )]
    pub etf_token_mint_account: Account<'info, Mint>,

    #[account(
        init_if_needed,
        payer = authority,
        associated_token::mint = etf_token_mint_account,
        associated_token::authority = authority,
    )]
    pub etf_token_ata: Account<'info, TokenAccount>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub rent: Sysvar<'info, Rent>,
    pub token_metadata_program: Program<'info, Metadata>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}