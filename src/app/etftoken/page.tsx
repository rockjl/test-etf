import EtfTokenFeature from '@/components/iswap/iswap-feature'
import TokenCreator from '@/components/iswap/token_creator'
import EtfMint from '@/components/iswap/iswap-etf-mint'

export default function Page() {
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold mb-6">ETF 管理平台</h2>
        <p className="text-muted-foreground mb-6">
          首先创建基础代币，然后使用这些代币构建ETF
        </p>
      </div>
      
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="text-xl font-semibold mb-4">1. 创建基础代币</h3>
          <TokenCreator />
        </div>
        
        <div>
          <h3 className="text-xl font-semibold mb-4">2. 创建ETF</h3>
          <EtfTokenFeature />
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="text-xl font-semibold mb-4">3. 铸造ETF</h3>
          <EtfMint />
        </div>
      </div>
    </div>
  )
}
