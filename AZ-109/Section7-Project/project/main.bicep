param location string
param vnet object
param storageAccountName string
param nsg object
param winWebConfig object
@secure()
param winWebAdminPassword string
param bastion object

var nsgAttachments = [
{
      vnetName:vnet.name
      subnetName:vnet.subnets[0].name
      addressPrefix:vnet.subnets[0].prefix
}
{
      vnetName:vnet.name
      subnetName:vnet.subnets[1].name
      addressPrefix:vnet.subnets[1].prefix
}
]

module devnet 'modules/network/vnet.bicep' = { 
   name: 'dev-network'
   params: { 
    name:vnet.name
    location: location
    addressPrefixes:vnet.addressPrefixes
    subnets:vnet.subnets
   }  
}

module storage 'modules/storage/storageAccount.bicep' = { 
    name: 'stcloudhublearningdevsan'
    params: { 
      name:storageAccountName
      location: location
    }
}


module sharednsg 'modules/security/nsg.bicep' = { 
   name: 'nsg-az104-shared-san-01'
   params: { 
      location:location
      name:nsg.name
      rules:nsg.rules
      attachments:nsgAttachments
   }
   dependsOn:[devnet]
}

module winWeb 'modules/compute/windowsVm.bicep'= { 
   name:'win-web-dev'
   params: { 
      location:location
      baseName:winWebConfig.baseName
      vmSize:winWebConfig.vmSize
      count:winWebConfig.count
      adminUserName:winWebConfig.adminUserName
      subnetId: devnet.outputs.subnetIds[0].id
      adminPassword:winWebAdminPassword 
   }

   dependsOn:[sharednsg]
}

module basPip 'modules/network/publicIp.bicep' =  { 
   name: 'bastion-ip'
   params: { 
      name:bastion.pipName
      location:location
      sku:'Standard'
      allocation:'Static'
   }
}

module bastionhost 'modules/security/bastion.bicep'= { 
   name: 'bastion'
   params:{ 
      name:bastion.name
      location:location
      subnetId:devnet.outputs.subnetIds[2].id
      publicIPId:basPip.outputs.PublicIPid
   }
}
