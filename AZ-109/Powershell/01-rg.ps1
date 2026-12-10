#create resource group

$ResourceGroupName ="rg-az104-dev-cli"
$Location = "southafricanorth"

New-AzResourceGroup -Name $ResourceGroupName -Location $Location