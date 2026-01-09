pub mod instructions_args;
pub mod states;
pub mod instructions;

use instructions::*;
use states::*;
use instructions_args::*;

use anchor_lang::prelude::*;

declare_id!("BfwzrkzY9bcVuCrN1pGV2bWLtm9EtnVtGepmgFbspDMg");

#[program]
pub mod iswap {
    use super::*;

    pub fn etf_token_create<'info>(
        ctx: Context<'_, '_, 'info, 'info, EtfTokenCreate<'info>>,
        args: EtfTokenArgs
    ) -> Result<()> {
        instructions::_etf_token_create(ctx, args)
    }

    // pub fn prepare_user_ata<'info>(
    //     ctx: Context<'_, '_, 'info, 'info, PrepareUserAta<'info>>,
    //     args: PrepareUserAtaArgs,
    // ) -> Result<()> {
    //     instructions::_prepare_user_ata(ctx, args)
    // }

    pub fn etf_token_mint<'info>(
        ctx: Context<'_, '_, 'info, 'info, EtfTokenTransaction<'info>>,
        etf_amount: u64,
    ) -> Result<()> {
        instructions::_etf_token_mint(ctx, etf_amount)
    }

    pub fn etf_token_burn<'info>(
        ctx: Context<'_, '_, 'info, 'info, EtfTokenTransaction<'info>>,
        etf_amount: u64,
    ) -> Result<()> {
        instructions::_etf_token_burn(ctx, etf_amount)
    }

    pub fn create_test_tokens(
        ctx: Context<CreateTestTokens>,
        args: TokenConfig,
    ) -> Result<()> {
        instructions::_create_test_tokens(ctx, args)
    }
}