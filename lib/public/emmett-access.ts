import 'server-only'
import {createHmac, timingSafeEqual} from 'node:crypto'
import {cookies} from 'next/headers'

export const emmettCookie = '__Host-fc-emmett-shop'
export const emmettSessionSeconds = 12 * 60 * 60

export type EmmettMember = {lastName: string; badge: string; name: string}

function config() {
  const secret = process.env.EMMETT_STOREFRONT_SECRET
  const raw = process.env.EMMETT_STOREFRONT_ROSTER
  if (!secret || !raw) return null
  const members = JSON.parse(raw) as EmmettMember[]
  const revision = createHmac('sha256', secret).update(raw).digest('hex')
  return {secret, members, revision}
}

const normalize = (name: string) => name.normalize('NFKC').trim().toLowerCase()

export function authenticateEmmettMember(lastName: string, badge: string) {
  const settings = config()
  if (!settings) return null
  const normalized = normalize(lastName)
  const index = settings.members.findIndex(member =>
    normalize(member.lastName) === normalized && member.badge === badge.trim()
  )
  if (index < 0) return null
  const expiration = Date.now() + emmettSessionSeconds * 1000
  const payload = index + '.' + expiration
  return {
    token: payload + '.' + sign(payload, settings),
    name: settings.members[index].name,
  }
}

function sign(payload: string, settings: {secret: string; revision: string}) {
  return createHmac('sha256', settings.secret)
    .update('emmett-storefront:' + settings.revision + ':' + payload).digest('hex')
}

export async function emmettStoreMember() {
  const settings = config()
  if (!settings) return null
  const token = (await cookies()).get(emmettCookie)?.value ?? ''
  const match = /^(\d{1,5})\.(\d{13})\.([0-9a-f]{64})$/.exec(token)
  if (!match || Number(match[2]) <= Date.now()) return null
  const expected = sign(match[1] + '.' + match[2], settings)
  if (!timingSafeEqual(Buffer.from(match[3], 'hex'), Buffer.from(expected, 'hex'))) return null
  return settings.members[Number(match[1])]?.name ?? null
}
