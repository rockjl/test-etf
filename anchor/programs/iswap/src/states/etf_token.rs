use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct EtfToken {
    pub mint_account: Pubkey,
    pub creator: Pubkey,
    pub create_at: i64,

    #[max_len(50)]
    pub descriptor: String,

    #[max_len(50)]
    pub assets: Vec<EtfAsset>,
}

#[account]
#[derive(InitSpace, Debug)]
pub struct EtfAsset {
    pub asset: Pubkey,
    pub weight: u64,
}

impl EtfToken {
    pub const SEED_PREFIX: &'static str = "etf_token_v3";
    pub const TOKEN_DECIMALS: u8 = 9;
}

#[error_code]
pub enum TokenMintError {
    #[msg("absence of necessary accounts!")]
    AbsenceAccounts,
    #[msg("invalid accounts!")]
    InvalidAccounts,
    #[msg("insufficient balance!")]
    InsufficientBalance,
}

#[derive(Debug)]
pub struct CustomError(pub String);

impl std::error::Error for CustomError {}

impl std::fmt::Display for CustomError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl From<CustomError> for anchor_lang::error::Error {
    fn from(e: CustomError) -> Self {
        Self::AnchorError(Box::new(AnchorError {
            error_name: ErrorCode::InvalidNumericConversion.name(),
            error_code_number: ErrorCode::InvalidNumericConversion.into(),
            error_msg: format!("{e}"),
            error_origin: None,
            compared_values: None,
        }))
    }
}