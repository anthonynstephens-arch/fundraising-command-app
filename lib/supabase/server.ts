import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import {viewAsIdentity} from '@/lib/portal/view-as'

export async function createClient({ignoreViewAs=false}={}) {
  const cookieStore = await cookies()
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: (items) => { try { items.forEach(({name,value,options}) => cookieStore.set(name,value,options)) } catch {} } } }
  )
  if(!ignoreViewAs){
    const preview=await viewAsIdentity()
    if(preview)client.auth.getUser=(async()=>({data:{user:preview.user},error:null})) as typeof client.auth.getUser
  }
  return client
}