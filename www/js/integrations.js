// Replace individual methods here with the corresponding consent-aware SDK.
// Only return a completed result after the underlying provider has verified it.
window.MakiServices = {
  attribution: () => ({country:'unknown', campaign:'unknown'}),
  track(event) {},
  // [{sku:'bay.coins500', price:'<localized price>'}, {sku:'bay.festival', price:...}]
  products: () => [],
  async purchase(sku) { return null },
  async restore() { return [] },
  async acknowledge(transactionId) {},
  rewardedReady(placement) { return false },
  async rewarded(placement, onPaid) { return null }
}

