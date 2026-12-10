$ResourceGroupName ="rg-az104-dev-cli"
$Location = "southafricanorth"
$VNetName          = "vnet-az104-dev-cli"
$AddressSpace      = "10.0.0.0/16"

New-AzVirtualNetwork -Name $VNetName -ResourceGroupName $ResourceGroupName `
-Location $Location -AddressPrefix $AddressSpace