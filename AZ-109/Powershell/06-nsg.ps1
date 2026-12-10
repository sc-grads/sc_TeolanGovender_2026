$ResourceGroupName ="rg-az104-dev-cli"
$Location = "southafricanorth"
$NsgName = "nsg-az104-dev-cli"
$VNetName = "vnet-az104-dev-cli"
$SubnetName = "snet-az104-dev-cli"

$AllowHttp=New-AzNetworkSecurityRuleConfig -Name "in-allow-http-from-internet-to-10-0-0-4" `
-Access Allow -Protocol Tcp -Direction Inbound -Priority 410 `
-SourceAddressPrefix Internet -SourcePortRange * `
-DestinationAddressPrefix '10.0.0.4' -DestinationPortRange 80

$AllowSsh=New-AzNetworkSecurityRuleConfig -Name "in-allow-ssh-admin" `
-Access Allow -Protocol Tcp -Direction Inbound -Priority 400 `
-SourceAddressPrefix Internet -SourcePortRange * `
-DestinationAddressPrefix '10.0.0.4' -DestinationPortRange 22

$Nsg=New-AzNetworkSecurityGroup -Name $NsgName `
  -ResourceGroupName $ResourceGroupName `
  -Location $Location `
  -SecurityRules $AllowHttp,$AllowSsh

  $VNet = Get-AzVirtualNetwork -Name $VNetName -ResourceGroupName $ResourceGroupName

Set-AzVirtualNetworkSubnetConfig -VirtualNetwork $VNet -Name $SubnetName `
-AddressPrefix "10.0.0.0/24" -NetworkSecurityGroup $Nsg

Set-AzVirtualNetwork -VirtualNetwork $VNet
