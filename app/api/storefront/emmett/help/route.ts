import {createHash} from 'node:crypto'
import {NextResponse} from 'next/server'
import {EMMETT_SLUG} from '@/lib/branding/product-builder'
import {emailSender, emailTransport} from '@/lib/portal/email-transport'
import {createAdminClient} from '@/lib/supabase/admin'

const reply = (body: object, status = 200) =>
  NextResponse.json(body, {status, headers: {'Cache-Control': 'no-store'}})

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const email = typeof body?.email === 'string' ? body.email.trim() : ''
  if (!name || name.length > 100 || /[\r\n]/.test(name) || email.length > 254 ||
      !/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/.test(email)) {
    return reply({error: 'Enter your name and a valid email address.'}, 400)
  }

  try {
    const db = createAdminClient()
    const {data: campaign, error} = await db.from('campaigns')
      .select('organization_id').eq('slug', EMMETT_SLUG).single()
    if (error) throw error

    const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const client = createHash('sha256').update('emmett-storefront-help:' + ip).digest('hex')
    const {data: count, error: rateError} = await db.rpc('count_store_password_attempt', {
      p_org: campaign.organization_id,
      p_client: client,
      p_bucket: Math.floor(Date.now() / 900000),
    })
    if (rateError) throw rateError
    if (Number(count) > 5) return reply({error: 'Too many requests. Try again in 15 minutes.'}, 429)

    const {from, bcc: recipient} = emailSender()
    const result = await emailTransport().sendMail({
      from,
      to: recipient,
      replyTo: email,
      subject: 'Emmett Personnel Store sign-in help',
      text: `A shopper requested help signing in to the Emmett Personnel Store.\n\nName: ${name}\nEmail: ${email}`,
    })
    if (!result.accepted.length) throw Error('Email rejected')
    return reply({ok: true})
  } catch {
    return reply({error: 'Could not send your request. Please try again.'}, 503)
  }
}
