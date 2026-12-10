$ResourceGroupName ="rg-az104-dev-cli"
$Location = "southafricanorth"
$NicName = "nic-az104-dev-cli"
$VNetName = "vnet-az104-dev-cli"
$SubnetName = "snet-az104-dev-cli"

$VNet = Get-AzVirtualNetwork -ResourceGroupName $ResourceGroupName -Name $VNetName
$Subnet = Get-AzVirtualNetworkSubnetConfig -Name $SubnetName -VirtualNetwork $VNet

New-AzNetworkInterface -Name $NicName `
-ResourceGroupName $ResourceGroupName `
-Location $Location `
-Subnet $Subnet `
-IpConfigurationName "ipconfig-web-01"