// components/token-creator.tsx
'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { useIswapProgram } from './iswap-data-access'
import { PublicKey } from '@solana/web3.js'
import { ellipsify } from '@/lib/utils'
import { toast } from 'sonner'
import { Plus, Trash2, Copy, ExternalLink } from 'lucide-react'

interface TokenConfig {
  name: string
  symbol: string
  description: string
  url: string
  initialSupply: number
  decimals: number
}

interface CreatedToken {
  config: TokenConfig
  mint: string
  metadata: string
  signature: string
}

export default function TokenCreator() {
  const { createTestTokens } = useIswapProgram() // 需要先添加到 useIswapProgram 中
  const [tokens, setTokens] = useState<TokenConfig[]>([
    {
      name: '',
      symbol: '',
      description: '',
      url: '',
      initialSupply: 0,
      decimals: 9
    }
  ])
  const [createdTokens, setCreatedTokens] = useState<CreatedToken[]>([])
  const [isCreating, setIsCreating] = useState(false)

  // 添加新代币表单
  const addTokenForm = () => {
    setTokens([...tokens, {
      name: '',
      symbol: '',
      description: '',
      url: '',
      initialSupply: 0,
      decimals: 9
    }])
  }

  // 移除代币表单
  const removeTokenForm = (index: number) => {
    if (tokens.length === 1) return
    const newTokens = [...tokens]
    newTokens.splice(index, 1)
    setTokens(newTokens)
  }

  // 更新代币配置
  const updateToken = (index: number, field: keyof TokenConfig, value: string | number) => {
    const newTokens = [...tokens]
    newTokens[index] = { ...newTokens[index], [field]: value }
    setTokens(newTokens)
  }

  // 逐个创建代币
  const createTokenOneByOne = async () => {
    setIsCreating(true)
    
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]
      
      if (!token.name || !token.symbol) {
        toast.error(`代币 #${i + 1} 名称和符号不能为空`)
        continue
      }
      
      try {
        toast.info(`正在创建代币: ${token.symbol}`, {
          description: `(${i + 1}/${tokens.length})`
        })
        
        const result = await createTestTokens.mutateAsync({
          name: token.name,
          symbol: token.symbol,
          description: token.description,
          url: token.url,
          initialSupply: token.initialSupply,
          decimals: token.decimals
        })
        
        if (result) {
          setCreatedTokens(prev => [...prev, {
            config: token,
            mint: result.mint.toBase58(),
            metadata: result.metadata.toBase58(),
            signature: result.signature
          }])
          
          toast.success(`代币 ${token.symbol} 创建成功`, {
            description: ellipsify(result.mint.toBase58())
          })
        }
      } catch (error) {
        console.error(`创建代币 ${token.symbol} 失败:`, error)
        toast.error(`创建代币 ${token.symbol} 失败`)
      }
    }
    
    setIsCreating(false)
  }

  // 批量创建所有代币（一次性提交多个交易）
  const createAllTokens = async () => {
    setIsCreating(true)
    
    const promises = tokens.map((token, index) => {
      if (!token.name || !token.symbol) {
        toast.error(`代币 #${index + 1} 名称和符号不能为空`)
        return Promise.resolve(null)
      }
      
      return createTestTokens.mutateAsync({
        name: token.name,
        symbol: token.symbol,
        description: token.description,
        url: token.url,
        initialSupply: token.initialSupply,
        decimals: token.decimals
      }).then(result => {
        if (result) {
          setCreatedTokens(prev => [...prev, {
            config: token,
            mint: result.mint.toBase58(),
            metadata: result.metadata.toBase58(),
            signature: result.signature
          }])
          
          toast.success(`代币 ${token.symbol} 创建成功`, {
            description: ellipsify(result.mint.toBase58())
          })
        }
        return result
      }).catch(error => {
        console.error(`创建代币 ${token.symbol} 失败:`, error)
        toast.error(`创建代币 ${token.symbol} 失败`)
        return null
      })
    })
    
    await Promise.allSettled(promises)
    setIsCreating(false)
  }

  // 复制地址到剪贴板
  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text)
    toast.success(`已复制 ${label}`)
  }

  // 清除所有已创建代币
  const clearCreatedTokens = () => {
    setCreatedTokens([])
    toast.success('已清除所有代币记录')
  }

  // 生成ETF配置
  const generateEtfConfig = () => {
    if (createdTokens.length === 0) {
      toast.error('请先创建至少一个代币')
      return null
    }
    
    const totalWeight = 100
    const weightPerToken = Math.floor(totalWeight / createdTokens.length)
    
    const etfConfig = {
      name: 'Custom ETF',
      symbol: 'ETF',
      description: 'Custom ETF composed of created tokens',
      url: 'https://etf.com/custom.json',
      assets: createdTokens.map((token, index) => ({
        token: new PublicKey(token.mint),
        weight: weightPerToken
      }))
    }
    
    // 复制到剪贴板
    const configString = JSON.stringify(etfConfig, null, 2)
    navigator.clipboard.writeText(configString)
    
    toast.success('ETF配置已复制到剪贴板', {
      description: '可在创建ETF时使用此配置'
    })
    
    return etfConfig
  }

  return (
    <Card className="w-full max-w-4xl">
      <CardHeader>
        <CardTitle>代币创建器</CardTitle>
        <CardDescription>
          逐个创建多个代币，可用于构建ETF资产池
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* 代币配置表单 */}
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-semibold">代币配置</h3>
            <div className="flex gap-2">
              <Button onClick={addTokenForm} size="sm" variant="outline">
                <Plus className="w-4 h-4 mr-1" />
                添加代币
              </Button>
            </div>
          </div>
          
          {tokens.map((token, index) => (
            <div key={index} className="border rounded-lg p-4 space-y-3">
              <div className="flex justify-between items-center">
                <h4 className="font-medium">代币 #{index + 1}</h4>
                <Button
                  onClick={() => removeTokenForm(index)}
                  size="sm"
                  variant="ghost"
                  disabled={tokens.length === 1}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor={`name-${index}`}>名称</Label>
                  <Input
                    id={`name-${index}`}
                    value={token.name}
                    onChange={(e) => updateToken(index, 'name', e.target.value)}
                    placeholder="例如: Apple Stock"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor={`symbol-${index}`}>符号</Label>
                  <Input
                    id={`symbol-${index}`}
                    value={token.symbol}
                    onChange={(e) => updateToken(index, 'symbol', e.target.value.toUpperCase())}
                    placeholder="例如: AAPL"
                  />
                </div>
                
                <div className="space-y-2 col-span-2">
                  <Label htmlFor={`description-${index}`}>描述</Label>
                  <Input
                    id={`description-${index}`}
                    value={token.description}
                    onChange={(e) => updateToken(index, 'description', e.target.value)}
                    placeholder="代币描述"
                  />
                </div>
                
                <div className="space-y-2 col-span-2">
                  <Label htmlFor={`url-${index}`}>Metadata URL</Label>
                  <Input
                    id={`url-${index}`}
                    value={token.url}
                    onChange={(e) => updateToken(index, 'url', e.target.value)}
                    placeholder="https://example.com/token.json"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor={`supply-${index}`}>初始供应量</Label>
                  <Input
                    id={`supply-${index}`}
                    type="number"
                    value={token.initialSupply}
                    onChange={(e) => updateToken(index, 'initialSupply', parseInt(e.target.value) || 0)}
                    placeholder="1000000"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor={`decimals-${index}`}>小数位数</Label>
                  <Input
                    id={`decimals-${index}`}
                    type="number"
                    value={token.decimals}
                    onChange={(e) => updateToken(index, 'decimals', parseInt(e.target.value) || 0)}
                    placeholder="9"
                    min="0"
                    max="18"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 创建按钮 */}
        <div className="flex gap-3">
          <Button
            onClick={createTokenOneByOne}
            disabled={isCreating || tokens.length === 0}
            className="flex-1"
          >
            {isCreating ? '创建中...' : '逐个创建代币'}
          </Button>
          
          <Button
            onClick={createAllTokens}
            disabled={isCreating || tokens.length === 0}
            variant="secondary"
            className="flex-1"
          >
            {isCreating ? '批量创建中...' : '批量创建所有代币'}
          </Button>
        </div>

        {/* 已创建代币列表 */}
        {createdTokens.length > 0 && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold">已创建代币</h3>
              <div className="flex gap-2">
                <Button onClick={generateEtfConfig} variant="outline" size="sm">
                  生成ETF配置
                </Button>
                <Button onClick={clearCreatedTokens} variant="destructive" size="sm">
                  清除记录
                </Button>
              </div>
            </div>
            
            <div className="grid gap-3">
              {createdTokens.map((token, index) => (
                <div key={index} className="border rounded-lg p-4">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h4 className="font-bold">{token.config.symbol}</h4>
                      <p className="text-sm text-muted-foreground">{token.config.name}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => copyToClipboard(token.mint, 'Mint地址')}
                      >
                        <Copy className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Mint地址:</span>
                      <span className="font-mono">{ellipsify(token.mint)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">供应量:</span>
                      <span>{token.config.initialSupply.toLocaleString()} {token.config.symbol}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">小数位:</span>
                      <span>{token.config.decimals}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}