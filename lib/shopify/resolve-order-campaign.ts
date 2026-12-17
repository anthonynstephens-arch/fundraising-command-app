// The order model has one owning campaign. Select only a campaign present in
// every mapped line, using a recorded checkout or existing order to resolve
// shared products. Genuine mixed/ambiguous orders must be reviewed, not guessed.
export function resolveOrderCampaign(
  lineCampaigns: string[][],
  checkoutCampaign: string | null,
  existingCampaign: string | null
): string | null {
  const groups=lineCampaigns.map(ids=>[...new Set(ids.filter(Boolean))]).filter(ids=>ids.length)
  if(!groups.length)return null
  const common=groups[0].filter(id=>groups.every(ids=>ids.includes(id)))
  if(!common.length){
    const all=[...new Set(groups.flat())].sort()
    throw Error('Order contains products from multiple fundraiser campaigns: '+all.join(', '))
  }
  if(existingCampaign){
    if(!common.includes(existingCampaign))throw Error('Existing order campaign attribution conflict; administrator review required.')
    if(checkoutCampaign && common.includes(checkoutCampaign) && checkoutCampaign!==existingCampaign)
      throw Error('Checkout conflicts with existing order attribution; administrator review required.')
    return existingCampaign
  }
  if(checkoutCampaign && common.includes(checkoutCampaign))return checkoutCampaign
  if(common.length===1)return common[0]
  throw Error('Shared products have ambiguous campaign attribution; administrator review required.')
}
