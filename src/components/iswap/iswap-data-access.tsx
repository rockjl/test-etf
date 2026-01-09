'use client'

import { getIswapProgram, getIswapProgramId, Iswap } from '@project/anchor'
import { useConnection } from '@solana/wallet-adapter-react'
import { Cluster, Keypair, PublicKey, TransactionSignature, Connection } from '@solana/web3.js'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useCluster } from '../cluster/cluster-data-access'
import { useAnchorProvider } from '../solana/solana-provider'
import { useTransactionToast } from '../use-transaction-toast'
import { toast } from 'sonner'

import { Program } from '@coral-xyz/anchor'
import * as anchor from '@coral-xyz/anchor'
import { TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token'
import { ellipsify } from '@/lib/utils'

interface EtfTokenCreateArgs {
  name: string
  symbol: string
  description: string
  url: string
  assets: Array<{
    token: PublicKey
    weight: number
  }>
}

export function useIswapProgram() {
  const { connection } = useConnection()
  const { cluster } = useCluster()
  const provider = useAnchorProvider()
  const transactionToast = useTransactionToast()
  const programId = useMemo(() => getIswapProgramId(cluster.network as Cluster), [cluster])
  const program = useMemo(() => getIswapProgram(provider, programId), [provider, programId])

  const getProgramAccount = useQuery({
    queryKey: ['get-program-account', { cluster }],
    queryFn: () => connection.getParsedAccountInfo(programId),
  })

  const etfTokenCreate = useMutation({
    mutationKey: ['etf-token-create', { cluster }],
    mutationFn: async (args: EtfTokenCreateArgs) => {
      // 1. 计算 Mint 账户 (确保使用ASCII编码)
      const [etfTokenMintAccount, mintBump] = anchor.web3.PublicKey.findProgramAddressSync(
        [
          Buffer.from('etf_token_v3'),
          Buffer.from(args.symbol, 'utf-8'), // 明确指定UTF-8编码，与Rust一致
        ],
        program.programId,
      )
      console.log('🔑 [前端] Mint PDA 计算:')
      console.log('   - 计算出的地址:', etfTokenMintAccount.toBase58())
      console.log('   - Bump:', mintBump)

      // 2. 计算 Info 账户 (需要mint地址作为种子)
      const [etfTokenInfo, infoBump] = anchor.web3.PublicKey.findProgramAddressSync(
        [
          Buffer.from('etf_token_v3'),
          etfTokenMintAccount.toBuffer(), // 种子是mint的地址，不是symbol
        ],
        program.programId,
      )
      console.log('📁 [前端] Info PDA 计算:')
      console.log('   - 计算出的地址:', etfTokenInfo.toBase58())
      console.log('   - Bump:', infoBump)

      const TOKEN_METADATA_PROGRAM_ID = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s')
      const [metadataAccount, metadataBump] = PublicKey.findProgramAddressSync(
        [Buffer.from('metadata'), TOKEN_METADATA_PROGRAM_ID.toBuffer(), etfTokenMintAccount.toBuffer()],
        TOKEN_METADATA_PROGRAM_ID,
      )

      console.log('🏷️  [前端] Metadata PDA 计算:')
      console.log('   - 计算出的地址:', metadataAccount.toBase58())
      console.log('   - Bump:', metadataBump)

      const remainingAccounts = []
      for (const asset of args.assets) {
        remainingAccounts.push({
          pubkey: asset.token,
          isSigner: false,
          isWritable: false,
        })

        const etfPdaAta = getAssociatedTokenAddressSync(
          asset.token,
          etfTokenInfo, // 所有者是ETF的PDA
          true, // 允许PDA作为所有者
        )
        remainingAccounts.push({
          pubkey: etfPdaAta,
          isSigner: false,
          isWritable: true,
        })
      }

      const formattedArgs = {
        name: args.name,
        symbol: args.symbol,
        description: args.description,
        url: args.url,
        assets: args.assets.map((asset) => ({
          asset: asset.token,
          weight: new anchor.BN(asset.weight.toString()),
        })),
      }

      console.log('🚀 [前端] 即将传入指令的账户:')
      console.log('   - etfTokenInfo:', etfTokenInfo.toBase58())
      console.log('   - metadataAccount:', metadataAccount.toBase58())
      console.log('   - etfTokenMintAccount:', etfTokenMintAccount.toBase58())
      console.log('   - tokenMetadataProgram:', TOKEN_METADATA_PROGRAM_ID.toBase58())

      return {
        tx: await program.methods
          .etfTokenCreate(formattedArgs)
          .accounts({
            etfTokenInfo,
            metadataAccount,
            etfTokenMintAccount,
            etfTokenAta: getAssociatedTokenAddressSync(etfTokenMintAccount, provider.wallet.publicKey),
            authority: provider.wallet.publicKey,
            rent: anchor.web3.SYSVAR_RENT_PUBKEY,
            tokenMetadataProgram: TOKEN_METADATA_PROGRAM_ID,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: anchor.web3.SystemProgram.programId,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          })
          .remainingAccounts(remainingAccounts)
          .rpc(),
        etfAddress: etfTokenMintAccount,
        etfInfoAddress: etfTokenInfo,
      }
    },
    onSuccess: async (result) => {
      const logs = await getTransactionLogs(connection, result.tx)
      if (logs) {
        console.log('📜 失败交易日志:')
        logs.forEach((log, index) => {
          console.log(`   [${index}] ${log}`)
        })
      }
      transactionToast(result.tx)

      toast.success(`ETF创建成功！地址: ${ellipsify(result.etfAddress.toBase58())}`, {
        duration: 10000, // 显示10秒
        action: {
          label: '复制',
          onClick: () => {
            navigator.clipboard.writeText(result.etfAddress.toBase58())
            toast.success('已复制到剪贴板')
          },
        },
      })
    },
    onError: async (error) => {
      const signature = error?.signature || error?.txid
      if (signature) {
        console.log('🔍 尝试获取失败交易的日志...')
        const logs = await getTransactionLogs(connection, signature)
        if (logs) {
          console.log('📜 失败交易日志:')
          logs.forEach((log, index) => {
            console.log(`   [${index}] ${log}`)
          })
        }
      }
      transactionToast(error.message)
    },
  })

  const createTestTokens = useMutation({
    mutationKey: ['create-token', { cluster }],
    mutationFn: async (args: {
      name: string
      symbol: string
      description: string
      url: string
      initialSupply: number
      decimals: number
    }) => {
      console.log('🎯 创建代币:', args.symbol)

      // 生成mint密钥对
      const mintKeypair = Keypair.generate()

      // 计算metadata PDA
      const TOKEN_METADATA_PROGRAM_ID = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s')
      const [metadataAccount] = PublicKey.findProgramAddressSync(
        [Buffer.from('metadata'), TOKEN_METADATA_PROGRAM_ID.toBuffer(), mintKeypair.publicKey.toBuffer()],
        TOKEN_METADATA_PROGRAM_ID,
      )

      console.log('📊 代币账户信息:')
      console.log('   - Mint地址:', mintKeypair.publicKey.toBase58())
      console.log('   - Metadata地址:', metadataAccount.toBase58())

      // 调用智能合约
      const signature = await program.methods
        .createTestTokens({
          name: args.name,
          symbol: args.symbol,
          uri: args.url,
          decimals: args.decimals,
          initialSupply: new anchor.BN(args.initialSupply * 10 ** args.decimals),
        })
        .accounts({
          mintAccount: mintKeypair.publicKey,
          metadataAccount,
          authority: provider.wallet.publicKey,
          rent: anchor.web3.SYSVAR_RENT_PUBKEY,
          tokenMetadataProgram: TOKEN_METADATA_PROGRAM_ID,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([mintKeypair])
        .rpc()

      console.log('✅ 代币创建交易:', signature)

      return {
        signature,
        mint: mintKeypair.publicKey,
        metadata: metadataAccount,
        name: args.name,
        symbol: args.symbol,
      }
    },
    onSuccess: (result) => {
      transactionToast(result.signature)
      console.log('🎉 代币创建成功:', {
        symbol: result.symbol,
        mint: result.mint.toBase58(),
        signature: result.signature,
      })
    },
    onError: (error) => {
      console.error('❌ 代币创建失败:', error)
      transactionToast(error.message)
    },
  })

  // 合并到创建etf的过程中
  // const parpareCreateAta = useMutation({
  //   mutationKey: ['prepare-ata', { cluster }],
  //   mutationFn: async (args: { baseMints: PublicKey[] }) => {
  //     const wallet = provider.wallet
  //     const remainingAccounts: any[] = [];
  //     args.baseMints.forEach((mint) => {
  //       remainingAccounts.push({
  //         pubkey: mint,
  //         isSigner: false,
  //         isWritable: false,
  //       })
  //       remainingAccounts.push({
  //         pubkey: getAssociatedTokenAddressSync(mint, wallet.publicKey),
  //         isSigner: false,
  //         isWritable: true,
  //       })
  //     });
  //     console.log('remainingAccounts:', remainingAccounts)
  //     const tx = await program.methods
  //       .prepareUserAta({
  //         baseMints: args.baseMints,
  //       })
  //       .accounts({
  //         authority: wallet.publicKey,
  //         systemProgram: anchor.web3.SystemProgram.programId,
  //         tokenProgram: TOKEN_PROGRAM_ID,
  //         associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
  //       })
  //       .remainingAccounts(remainingAccounts)
  //       .rpc();
  //     return {
  //       signature: tx,
  //     }
  //   },
  //   onSuccess: (result) => {
  //     transactionToast('✅ ATA创建成功')
  //     console.log('✅ ATA创建成功:', {
  //       signature: result.signature,
  //     })
  //   },
  // })

  const tokenBurn = useMutation({
    mutationKey: ['token-burn', { cluster }],
    mutationFn: async (args: { etfAddress: PublicKey; etf_amount: number }) => {
      const [etfTokenInfoAddress] = deriveEtfInfoAccount(args.etfAddress, program)
      const etfInfo = await program.account.etfToken.fetch(etfTokenInfoAddress)
      const remainingAccounts = []
      // 为每个基础代币构建账户列表
      for (const asset of etfInfo.assets) {
        // 1. 基础代币的Mint账户
        remainingAccounts.push({
          pubkey: asset.asset,
          isSigner: false,
          isWritable: true, // Mint账户需要可写以更新总供应量
        })

        // 2. 基础代币的Mint Authority（需要有铸币权限）
        // 注意：这里假设用户钱包有铸币权限，实际测试中可能需要单独账户
        remainingAccounts.push({
          pubkey: provider.wallet.publicKey, // 或专门的Mint Authority地址
          isSigner: true,
          isWritable: false,
        })

        // 3. ETF PDA的ATA账户（接收铸造的基础代币）
        const etfPdaAta = getAssociatedTokenAddressSync(asset.asset, etfTokenInfoAddress, true)
        remainingAccounts.push({
          pubkey: etfPdaAta,
          isSigner: false,
          isWritable: true,
        })
      }
      const userEtfAta = getAssociatedTokenAddressSync(
        args.etfAddress,
        provider.wallet.publicKey, // 用户钱包，不是 etfTokenInfoAddress！
      )
      // const RECEIVER_ADDRESS = new PublicKey("CQofcGmXq2k3mmjaGVUHRkdBnR1gNqojrzpvqiZeDign");
      const receiverKeypair = anchor.web3.Keypair.fromSecretKey(
        Uint8Array.from([
          62,39,119,28,13,119,126,154,243,23,251,
          237,188,27,249,108,1,78,51,88,106,63,102,
          253,251,110,19,10,104,255,224,176,169,137,
          174,9,15,177,150,75,238,177,23,224,118,142,
          133,153,167,131,167,33,128,6,33,104,64,202,
          172,191,32,20,116,55
        ]) // 从环境变量或配置读取
      );
      const signature = await program.methods
        .etfTokenBurn(new anchor.BN(args.etf_amount))
        .accounts({
          etfTokenInfo: etfTokenInfoAddress,
          etfTokenMintAccount: args.etfAddress,
          etfTokenAta: userEtfAta,
          authority: provider.wallet.publicKey,
          receiverAccount: receiverKeypair.publicKey,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: anchor.web3.SystemProgram.programId,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        })
        .remainingAccounts(remainingAccounts)
        .signers([receiverKeypair])
        .rpc();
      return {
        etfAddress: args.etfAddress,
        signature,
      }
    },
      onSuccess: (result) => {
        transactionToast(result.signature)
        console.log('🎉 代币销毁成功:', {
          etfAddress: result.etfAddress.toBase58(),
          signature: result.signature,
        })
      },
      onError: (error) => {
        console.error('❌ 代币销毁失败:', error)
        transactionToast(error.message)
      },
    })

  const tokenMint = useMutation({
    mutationKey: ['token-mint', { cluster }],
    mutationFn: async (args: { etfAddress: PublicKey; etf_amount: number }) => {
      const [etfTokenInfoAddress] = deriveEtfInfoAccount(args.etfAddress, program)
      const etfInfo = await program.account.etfToken.fetch(etfTokenInfoAddress)

      const remainingAccounts = []
      // 为每个基础代币构建账户列表
      for (const asset of etfInfo.assets) {
        // 1. 基础代币的Mint账户
        remainingAccounts.push({
          pubkey: asset.asset,
          isSigner: false,
          isWritable: true, // Mint账户需要可写以更新总供应量
        })

        // 2. 基础代币的Mint Authority（需要有铸币权限）
        // 注意：这里假设用户钱包有铸币权限，实际测试中可能需要单独账户
        remainingAccounts.push({
          pubkey: provider.wallet.publicKey, // 或专门的Mint Authority地址
          isSigner: true,
          isWritable: false,
        })

        // 3. ETF PDA的ATA账户（接收铸造的基础代币）
        const etfPdaAta = getAssociatedTokenAddressSync(asset.asset, etfTokenInfoAddress, true)
        remainingAccounts.push({
          pubkey: etfPdaAta,
          isSigner: false,
          isWritable: true,
        })
      }

      const userEtfAta = getAssociatedTokenAddressSync(
        args.etfAddress,
        provider.wallet.publicKey, // 用户钱包，不是 etfTokenInfoAddress！
      )
      const RECEIVER_ADDRESS = new PublicKey("CQofcGmXq2k3mmjaGVUHRkdBnR1gNqojrzpvqiZeDign");
      console.log("用户申购ETF数量:", args.etf_amount);
      const signature = await program.methods
        .etfTokenMint(new anchor.BN(args.etf_amount))
        .accounts({
          etfTokenInfo: etfTokenInfoAddress,
          etfTokenMintAccount: args.etfAddress,
          etfTokenAta: userEtfAta,
          authority: provider.wallet.publicKey,
          receiverAccount: RECEIVER_ADDRESS,
          tokenProgram: TOKEN_PROGRAM_ID,
          systemProgram: anchor.web3.SystemProgram.programId,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        })
        .remainingAccounts(remainingAccounts)
        .rpc()
      return signature
    },
    onSuccess: async (tx) => {
      const logs = await getTransactionLogs(connection, tx)
      if (logs) {
        console.log('📜 失败交易日志:')
        logs.forEach((log, index) => {
          console.log(`   [${index}] ${log}`)
        })
      }
      transactionToast(tx)
      console.log('🎉 ETF铸造成功:')
    },
    onError: (error) => {
      console.error('❌ ETF铸造失败:', error)
      transactionToast(error.message)
    },
  });

  return {
    program,
    programId,
    getProgramAccount,
    // parpareCreateAta,
    tokenBurn,
    etfTokenCreate,
    createTestTokens,
    tokenMint,
  }
}

export function deriveEtfTokenMintAccount(symbol: string, program: Program<Iswap>) {
  return anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from('etf_token_v3'), Buffer.from(symbol)],
    program.programId,
  )
}

export function deriveEtfInfoAccount(seeds: string | PublicKey, program: Program<Iswap>) {
  let mintAccount: PublicKey

  if (typeof seeds === 'string') {
    ;[mintAccount] = deriveEtfTokenMintAccount(seeds, program)
  } else {
    mintAccount = seeds
  }

  return anchor.web3.PublicKey.findProgramAddressSync(
    [Buffer.from('etf_token_v3'), mintAccount.toBuffer()],
    program.programId,
  )
}

export async function getTransactionLogs(
  connection: Connection,
  signature: TransactionSignature,
  maxRetries = 10,
  retryDelay = 1000,
) {
  let retries = 0

  while (retries < maxRetries) {
    try {
      const txInfo = await connection.getTransaction(signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      })

      if (txInfo && txInfo.meta && txInfo.meta.logMessages) {
        return txInfo.meta.logMessages
      }

      // 如果没有日志，等待并重试
      if (retries < maxRetries - 1) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay))
      }
    } catch (error) {
      console.warn(`获取交易日志失败 (尝试 ${retries + 1}/${maxRetries}):`, error.message)
    }

    retries++
  }

  return null
}
