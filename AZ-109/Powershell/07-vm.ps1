$ResourceGroupName = "rg-az104-dev-cli"
$Location = "southafricanorth"
$VmName = "vm-az104-dev-cli"
$VmSize = "Standard_DS1"
$NicName = "nic-az104-dev-cli"

$VmConfig = New-AzVMConfig -Name $VmName -VMSize $VmSize

$Credential = Get-Credential 
$VmConfig   = Set-AzVMOperatingSystem -VM $VmConfig `
              -Linux -ComputerName $VmName -Credential $Credential

$VmConfig = Set-AzVMSourceImage -VM $VmConfig `
            -PublisherName "Canonical" -Offer "ubuntu-24_04-lts" `
            -Skus "server" -Version "latest"

$Nic = Get-AzNetworkInterface -Name $NicName -ResourceGroupName $ResourceGroupName

$VmConfig = Add-AzVMNetworkInterface -VM $VmConfig -Id $Nic.Id

New-AzVM -ResourceGroupName $ResourceGroupName -Location $Location -VM $VmConfig