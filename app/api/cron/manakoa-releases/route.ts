import {reconcile} from '@/lib/manakoa/release-server'
export const maxDuration=120
export async function GET(req:Request){
 if(!process.env.CRON_SECRET||req.headers.get('authorization')!=='Bearer '+process.env.CRON_SECRET)return new Response(null,{status:401})
 return Response.json(await reconcile())
}
