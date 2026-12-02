import {createHash} from 'node:crypto'
import {NextResponse} from 'next/server'
import {EMMETT_SLUG} from '@/lib/branding/product-builder'
import {authenticateEmmettMember, emmettCookie, emmettSessionSeconds} from '@/lib/public/emmett-access'
import {createAdminClient} from '@/lib/supabase/admin'

function reply(body: object, status = 200) {
  return NextResponse.json(body, {status, headers: {'Cache-Control': 'no-store'}})
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const lastName = typeof body?.lastName === 'string' ? body.lastName.trim() : ''
    const badge = typeof body?.badge === 'string' ? body.badge.trim() : ''
    if (!lastName || lastName.length > 80 || !/^\d{3,8}$/.test(badge)) {
      return reply({error: 'Enter your last name and badge number.'}, 400)
    }
    const db = createAdminClient()
    const {data: campaign, error} = await db.from('campaigns')
      .select('organization_id').eq('slug', EMMETT_SLUG).single()
    if (error) throw error
    const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const client = createHash('sha256').update('emmett-storefront:' + ip).digest('hex')
    const {data: count, error: rateError} = await db.rpc('count_store_password_attempt', {
      p_org: campaign.organization_id,
      p_client: client,
      p_bucket: Math.floor(Date.now() / 900000),
    })
    if (rateError) throw rateError
    if (Number(count) > 10) return reply({error: 'Too many attempts. Try again in 15 minutes.'}, 429)

    const token = authenticateEmmettMember(lastName, badge)
    if (!token) return reply({error: 'That last name and badge number did not match.'}, 403)
    const response = reply({ok: true})
    response.cookies.set(emmettCookie, token, {
      httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: emmettSessionSeconds,
    })
    return response
  } catch {
    return reply({error: 'Store sign-in is temporarily unavailable.'}, 503)
  }
}
