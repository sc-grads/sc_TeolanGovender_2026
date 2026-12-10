$ResourceGroupName ="rg-az104-dev-cli"
$VNetName          = "vnet-az104-dev-cli"
$SubnetName         = "snet-az104-dev-cli"
$SubnetAddressPrefix = "10.0.0.0/24"

$VNet = Get-AzVirtualNetwork -ResourceGroupName $ResourceGroupName -Name $VNetName

Add-AzVirtualNetworkSubnetConfig -Name $SubnetName -VirtualNetwork $VNet `
-AddressPrefix $SubnetAddressPrefix

$VNet | Set-AzVirtualNetwork