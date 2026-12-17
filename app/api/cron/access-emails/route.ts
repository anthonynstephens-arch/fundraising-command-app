import {finalizeAgreement} from "@/lib/macac-agreement/server"
import {deliverCollectionAssignmentEmails} from '@/lib/portal/collection-assignment-email'
import {NextResponse} from 'next/server'
import {deliverAccessEmails} from '@/lib/portal/access-email'
import {deliverMacacNotices} from '@/lib/portal/macac-access-mail'
export const maxDuration=300
export async function GET(request:Request){
 if(!process.env.CRON_SECRET||request.headers.get('authorization')!==`Bearer ${process.env.CRON_SECRET}`)return NextResponse.json({error:'Unauthorized'},{status:401})
 const [access,macac,collections,agreement]=await Promise.all([deliverAccessEmails(),deliverMacacNotices(),deliverCollectionAssignmentEmails(),finalizeAgreement().catch(()=>{console.error("MACAC agreement retry unavailable");return {deferred:true}})])
 return NextResponse.json({access,macac,collections,agreement})
}
