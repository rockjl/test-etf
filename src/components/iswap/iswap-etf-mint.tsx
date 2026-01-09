'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { useIswapProgram } from './iswap-data-access'
import { PublicKey } from '@solana/web3.js'
import { toast } from 'sonner'
import { ellipsify } from '@/lib/utils'

export default function EtfMint() {
    const { program, tokenMint, tokenBurn } = useIswapProgram()
    const [etfAddress, setEtfAddress] = useState('')
    const [lamports, setLamports] = useState('1000')
    const [mintLoading, setMintLoading] = useState(false)
    const [burnLoading, setBurnLoading] = useState(false)

    const handleMint = async () => {
        if (!etfAddress.trim()) {
            toast.error('请输入 ETF 地址')
            return
        }

        try {
            const etfPubkey = new PublicKey(etfAddress)
            const lamportsNum = parseInt(lamports) || 1000

            setMintLoading(true)
            
            await tokenMint.mutateAsync({
                etfAddress: etfPubkey,
                etf_amount: lamportsNum,
            })
            
            toast.success('ETF 铸造成功！')
        } catch (error: any) {
            console.error('ETF 铸造失败:', error)
            toast.error(`铸造失败: ${error.message}`)
        } finally {
            setMintLoading(false)
        }
    }
    const handleBurn = async () => {
        if (!etfAddress.trim()) {
            toast.error('请输入 ETF 地址')
            return
        }

        try {
            const etfPubkey = new PublicKey(etfAddress)
            const lamportsNum = parseInt(lamports) || 1000

            setBurnLoading(true)
            
            await tokenBurn.mutateAsync({
                etfAddress: etfPubkey,
                etf_amount: lamportsNum,
            })
            
            toast.success('ETF 赎回成功！')
        } catch (error: any) {
            console.error('ETF 赎回失败:', error)
            toast.error(`赎回失败: ${error.message}`)
        } finally {
            setBurnLoading(false)
        }
    }

    return (
        <Card className="w-full">
            <CardHeader>
                <CardTitle>铸造 ETF 代币</CardTitle>
                <CardDescription>
                    铸造您创建的 ETF 代币
                </CardDescription>
            </CardHeader>
            
            <CardContent className="space-y-4">
                <div className="space-y-2">
                    <Label htmlFor="etf-address">ETF 地址</Label>
                    <Input
                        id="etf-address"
                        value={etfAddress}
                        onChange={(e) => setEtfAddress(e.target.value)}
                        placeholder="例如: 7LGSffAEzbGg76yqLHzpmooyZHtrC1rk78ZDskwBPWB"
                    />
                    <p className="text-xs text-gray-500">
                        输入您创建的 ETF 代币地址
                    </p>
                </div>
                
                <div className="space-y-2">
                    <Label htmlFor="lamports">铸造数量</Label>
                    <Input
                        id="lamports"
                        type="number"
                        value={lamports}
                        onChange={(e) => setLamports(e.target.value)}
                        placeholder="例如: 1000"
                        min="1"
                    />
                    <p className="text-xs text-gray-500">
                        要铸造的 ETF 代币数量
                    </p>
                </div>
                
                <Button 
                    onClick={handleMint}
                    disabled={mintLoading || !etfAddress.trim()}
                    className="w-full"
                >
                    {mintLoading ? '铸造中...' : '铸造 ETF 代币'}
                </Button>

                <Button 
                    onClick={handleBurn}
                    disabled={burnLoading || !etfAddress.trim()}
                    className="w-full"
                >
                    {burnLoading ? '赎回中...' : '赎回 ETF 代币'}
                </Button>
            </CardContent>
        </Card>
    )
}