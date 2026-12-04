import PortalShell from '@/components/portal/PortalShell'
import {OverviewBrief} from '@/components/portal/OverviewOperations'
import '@/components/portal/overview.css'
export const dynamic='force-dynamic'
export default async function Review({searchParams}:{searchParams:Promise<{canvas?:string}>}){
 const {canvas}=await searchParams
 if(!canvas)return <main style={{background:'#dce4ed',display:'grid',justifyContent:'center',padding:20}}><iframe title="Mobile layout preview" src="/layout-review?canvas=1" style={{width:390,height:844,border:0}}/></main>
 return <PortalShell greetingName="Kyle" org={{slug:'play-manakoa',name:'Play Manakoa',logo_url:'/brand/manakoa/logo.png',is_active:true}} campaign={{id:'preview',name:'Manakoa Volleyball Club'}} campaigns={[]} userEmail="Layout preview" organizationId="layout-fixture" platform={false} canEditCampaign={true} departmentCheckedAt={Date.now()}><OverviewBrief organizationId="layout-fixture" campaignId="preview" orders={0} awaiting={0} canManage={true}/><p>Isolated layout review · No customer data</p></PortalShell>
}