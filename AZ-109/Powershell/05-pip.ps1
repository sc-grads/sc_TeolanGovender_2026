$ResourceGroupName ="rg-az104-dev-cli"
$Location = "southafricanorth"
$PublicIpName = "pip-az104-dev-cli"
$NicName = "nic-az104-dev-cli"
$IpConfigName = "ipconfig-web-01"

$Pip = New-AzPublicIpAddress -Name $PublicIpName `
-ResourceGroupName $ResourceGroupName `
-Location $Location `
-Sku Standard `
-AllocationMethod Static

$Nic = Get-AzNetworkInterface -Name $NicName -ResourceGroupName $ResourceGroupName

Set-AzNetworkInterfaceIpConfig -Name $IpConfigName `
-NetworkInterface $Nic `
-PublicIpAddress $Pip | Out-Null

Set-AzNetworkInterface -NetworkInterface $Nic