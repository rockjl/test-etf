use anchor_lang::prelude::*;
use anchor_spl:: {
    associated_token::AssociatedToken, metadata::{
        CreateMetadataAccountsV3,
        Metadata,
        create_metadata_accounts_v3,
        mpl_token_metadata::types::DataV2,
    }, token::{Mint, MintTo, Token, TokenAccount, mint_to}
};

pub fn _create_test_tokens(
    ctx: Context<CreateTestTokens>,
    args: TokenConfig,
) -> Result<()> {
    msg!("Creating test tokens...");

    // let cpi_accounts = MintTo {
    //     mint: ctx.accounts.mint_account.to_account_info(),
    //     to: ctx.accounts.ata_account.to_account_info(),
    //     authority: ctx.accounts.authority.to_account_info(),
    // };

    // let cpi_program = ctx.accounts.token_program.to_account_info();
    // let cpi_ctx = CpiContext::new(cpi_program, cpi_accounts);
    // mint_to(cpi_ctx, 1_000_000 * 10u64.pow(9))?;

    create_metadata_accounts_v3(
        CpiContext::new(
            ctx.accounts.token_metadata_program.to_account_info(),
            CreateMetadataAccountsV3 {
                metadata: ctx.accounts.metadata_account.to_account_info(),
                mint: ctx.accounts.mint_account.to_account_info(),
                mint_authority: ctx.accounts.authority.to_account_info(),
                payer: ctx.accounts.authority.to_account_info(),
                update_authority: ctx.accounts.authority.to_account_info(),
                system_program: ctx.accounts.system_program.to_account_info(),
                rent: ctx.accounts.rent.to_account_info(),
            }
        ),
        DataV2 { 
            name: args.name, 
            symbol: args.symbol, 
            uri: args.uri, 
            seller_fee_basis_points: 0, 
            creators: None, 
            collection: None, 
            uses: None 
        },
        false,
        true,
        None,
    )?;

    msg!("Test tokens created successfully!");
    msg!("TEST Mint: {}", ctx.accounts.mint_account.key());

    Ok(())
}

#[account]
pub struct TokenConfig {
    pub name: String,
    pub symbol: String,
    pub uri: String,
    pub decimals: u8,
    pub initial_supply: u64,
}

#[derive(Accounts)]
#[instruction(args: TokenConfig)]
pub struct CreateTestTokens<'info> {
    #[account(
        init_if_needed, 
        payer = authority, 
        mint::decimals = args.decimals,
        mint::authority = authority,
    )]
    pub mint_account: Account<'info, Mint>,

    /// CHECK: PDA derived by Token Metadata program
    #[account(
        mut,
        seeds = [
            b"metadata",
            token_metadata_program.key().as_ref(),
            mint_account.key().as_ref(),
        ],
        bump,
        seeds::program = token_metadata_program.key(),
    )]
    pub metadata_account: UncheckedAccount<'info>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub rent: Sysvar<'info, Rent>,
    pub token_metadata_program: Program<'info, Metadata>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}