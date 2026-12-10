$ResourceGroupName = "rg-az104-dev-cli"
$StorageAccountName = "saaz104devcli" 
$Location = "southafricanorth"
$Kind              = "StorageV2"  
$Sku               = "Standard_LRS"   

New-AzStorageAccount -ResourceGroupName $ResourceGroupName `
-Name $StorageAccountName `
-Location $Location `
-Kind $Kind `
-SkuName $Sku


