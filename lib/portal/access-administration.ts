import {authorizeOrganizationManagement} from './authorize-organization-management'

export async function authorizeAccessAdministration(organizationId:string){
 const gate=await authorizeOrganizationManagement(organizationId)
 return {...gate,ok:gate.ok&&(gate.platform||gate.role==='owner'||gate.role==='admin')}
}
export function canEditAccessRole(gate:{platform:boolean;role:string|null|undefined},currentRole:string,nextRole?:string){
 return gate.platform||gate.role==='owner'||(currentRole!=='owner'&&nextRole!=='owner')
}
