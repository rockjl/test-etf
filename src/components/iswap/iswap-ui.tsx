'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { useIswapProgram } from './iswap-data-access'
import { PublicKey } from '@solana/web3.js'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { ellipsify } from '@/lib/utils'

export function EtfTokenCreate() {
  const { etfTokenCreate } = useIswapProgram()
  
  const [createdEtf, setCreatedEtf] = useState<{
    address: string;
    name: string;
    symbol: string;
  } | null>(null);

  // ETF基本信息
  const [etfInfo, setEtfInfo] = useState({
    name: 'My ETF',
    symbol: 'MYETF',
    description: 'A custom ETF',
    url: 'https://example.com/metadata.json'
  })
  
  // 资产列表
  const [assets, setAssets] = useState([
    { token: '', weight: 50 },
    { token: '', weight: 50 }
  ])

  // 添加新的资产行
  const addAsset = () => {
    setAssets([...assets, { token: '', weight: 0 }])
  }

  // 删除资产行
  const removeAsset = (index: number) => {
    if (assets.length <= 1) {
      toast.error('至少需要一个资产')
      return
    }
    const newAssets = [...assets]
    newAssets.splice(index, 1)
    setAssets(newAssets)
  }

  // 更新资产信息
  const updateAsset = (index: number, field: 'token' | 'weight', value: string) => {
    const newAssets = [...assets]
    
    if (field === 'token') {
      newAssets[index].token = value
    } else {
      const weight = parseFloat(value) || 0
      newAssets[index].weight = Math.max(0, Math.min(100, weight))
    }
    
    setAssets(newAssets)
  }

  // 计算总权重
  const totalWeight = assets.reduce((sum, asset) => sum + asset.weight, 0)

  // 验证并创建ETF
  const handleCreateEtf = async () => {
    // 验证基本输入
    if (!etfInfo.name.trim() || !etfInfo.symbol.trim()) {
      toast.error('请输入ETF名称和符号')
      return
    }

    // 验证所有资产都有代币地址
    const invalidAssets = assets.filter(asset => !asset.token.trim())
    if (invalidAssets.length > 0) {
      toast.error('请填写所有代币地址')
      return
    }

    // 验证代币地址格式
    const invalidAddresses = []
    const validTokens = []
    const baseMints = []
    
    for (const asset of assets) {
      try {
        const pubkey = new PublicKey(asset.token.trim())
        validTokens.push({
          token: pubkey,
          weight: Math.floor(asset.weight) // 使用整数权重
        });
        baseMints.push(pubkey);
      } catch (error) {
        invalidAddresses.push(asset.token)
      }
    }

    if (invalidAddresses.length > 0) {
      toast.error(`无效的代币地址: ${invalidAddresses.join(', ')}`)
      return
    }

    // 验证权重总和
    if (Math.abs(totalWeight - 100) > 0.01) {
      toast.error(`权重总和必须是100%，当前是${totalWeight.toFixed(2)}%`)
      return
    }

    // 创建ETF
    try {
      const result = await etfTokenCreate.mutateAsync({
        name: etfInfo.name,
        symbol: etfInfo.symbol,
        description: etfInfo.description,
        url: etfInfo.url,
        assets: validTokens
      })
      setCreatedEtf({
        address: result.etfAddress.toBase58(),
        name: etfInfo.name,
        symbol: etfInfo.symbol
      });
      toast.success('ETF创建成功！')
    } catch (error: any) {
      console.error('ETF创建失败:', error)
      toast.error(`创建失败: ${error.message}`)
    }
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>创建ETF（测试版）</CardTitle>
        <CardDescription>
          简单配置ETF，从您创建的基础代币中组合
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {/* ETF基本信息 */}
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">ETF基本信息</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>ETF名称</Label>
              <Input
                value={etfInfo.name}
                onChange={(e) => setEtfInfo({...etfInfo, name: e.target.value})}
                placeholder="例如: Tech ETF"
              />
            </div>
            
            <div className="space-y-2">
              <Label>ETF符号</Label>
              <Input
                value={etfInfo.symbol}
                onChange={(e) => setEtfInfo({...etfInfo, symbol: e.target.value.toUpperCase()})}
                placeholder="例如: TECH"
              />
            </div>
            
            <div className="space-y-2 col-span-2">
              <Label>描述</Label>
              <Input
                value={etfInfo.description}
                onChange={(e) => setEtfInfo({...etfInfo, description: e.target.value})}
                placeholder="ETF描述"
              />
            </div>
            
            <div className="space-y-2 col-span-2">
              <Label>Metadata URL</Label>
              <Input
                value={etfInfo.url}
                onChange={(e) => setEtfInfo({...etfInfo, url: e.target.value})}
                placeholder="https://example.com/metadata.json"
              />
            </div>
          </div>
        </div>

        {/* 资产配置 */}
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-semibold">资产配置</h3>
            <Button onClick={addAsset} size="sm" variant="outline">
              <Plus className="w-4 h-4 mr-1" />
              添加资产
            </Button>
          </div>
          
          <div className="space-y-4">
            {assets.map((asset, index) => (
              <div key={index} className="border rounded-lg p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="font-medium">资产 #{index + 1}</h4>
                  <Button
                    onClick={() => removeAsset(index)}
                    size="sm"
                    variant="ghost"
                    disabled={assets.length <= 1}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2 col-span-2">
                    <Label>代币地址</Label>
                    <Input
                      value={asset.token}
                      onChange={(e) => updateAsset(index, 'token', e.target.value)}
                      placeholder="例如: MEj1hKaGLGVPnuBQNXVpR71eDsBEaMZAceeZA7nW4CW"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label>权重 (%)</Label>
                    <Input
                      type="number"
                      value={asset.weight}
                      onChange={(e) => updateAsset(index, 'weight', e.target.value)}
                      placeholder="0-100"
                      min="0"
                      max="100"
                      step="0.01"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          
          {/* 权重总计 */}
          <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
            <span className="font-medium">权重总计:</span>
            <span className={`font-bold ${Math.abs(totalWeight - 100) < 0.01 ? 'text-green-600' : 'text-red-600'}`}>
              {totalWeight.toFixed(2)}% 
              {Math.abs(totalWeight - 100) < 0.01 ? ' ✓' : ' (需要等于100%)'}
            </span>
          </div>
          
          <div className="text-sm text-gray-500 space-y-1">
            <p>💡 使用说明:</p>
            <p>1. 在左侧页面创建基础代币，获取代币地址</p>
            <p>2. 将代币地址复制到这里</p>
            <p>3. 设置每个代币的权重百分比，总和必须是100%</p>
          </div>
        </div>

        {/* 创建按钮 */}
        <Button 
          onClick={handleCreateEtf}
          disabled={etfTokenCreate.isPending}
          className="w-full"
          size="lg"
        >
          {etfTokenCreate.isPending ? '创建中...' : '创建ETF'}
        </Button>
        {createdEtf && (
          <div className="mt-6 p-4 border rounded-lg bg-green-50">
            <h3 className="text-lg font-semibold text-green-800 mb-2">✅ ETF创建成功</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">名称:</span>
                <span className="font-medium">{createdEtf.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">符号:</span>
                <span className="font-medium">{createdEtf.symbol}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-600">地址:</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">
                    {ellipsify(createdEtf.address)}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(createdEtf.address);
                      toast.success('已复制到剪贴板');
                    }}
                  >
                    复制
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}