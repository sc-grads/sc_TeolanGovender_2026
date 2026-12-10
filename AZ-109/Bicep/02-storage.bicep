resource sa 'Microsoft.Storage/storageAccounts@2025-01-01' = {
  name : 'sttesterteo100'
  location: 'southafricanorth'
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
}
