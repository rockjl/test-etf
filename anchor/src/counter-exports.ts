// Here we export some useful types and functions for interacting with the Anchor program.
import { AnchorProvider, Program } from '@coral-xyz/anchor'
import { Cluster, PublicKey } from '@solana/web3.js'
import CounterIDL from '../target/idl/counter.json'
import IswapIDL from '../target/idl/iswap.json'
import type { Counter } from '../target/types/counter'
import type { Iswap } from '../target/types/iswap'

// Re-export the generated IDL and type
export { Counter, CounterIDL }
export { Iswap, IswapIDL }

// The programId is imported from the program IDL.
export const COUNTER_PROGRAM_ID = new PublicKey(CounterIDL.address)
export const ISWAP_PROGRAM_ID = new PublicKey(IswapIDL.address)

// This is a helper function to get the Counter Anchor program.
export function getCounterProgram(provider: AnchorProvider, address?: PublicKey): Program<Counter> {
  return new Program({ ...CounterIDL, address: address ? address.toBase58() : CounterIDL.address } as Counter, provider)
}

export function getIswapProgram(provider: AnchorProvider, address?: PublicKey) : Program<Iswap> {
  return new Program({ ...IswapIDL, address: address ? address.toBase58() : IswapIDL.address } as Iswap, provider)
}

// This is a helper function to get the program ID for the Counter program depending on the cluster.
export function getCounterProgramId(cluster: Cluster) {
  switch (cluster) {
    case 'devnet':
    case 'testnet':
      return new PublicKey('CDHMZTEghgmKrGZVBagRCuYdCA9hH94LosYEoQ9dx4RG')
    case 'mainnet-beta':
    default:
      return COUNTER_PROGRAM_ID
  }
}

export function getIswapProgramId(cluster: Cluster) {
  switch (cluster) {
    case 'devnet':
    case 'testnet':
      return new PublicKey('BfwzrkzY9bcVuCrN1pGV2bWLtm9EtnVtGepmgFbspDMg')
    case 'mainnet-beta':
    default:
      return ISWAP_PROGRAM_ID
  }
}
