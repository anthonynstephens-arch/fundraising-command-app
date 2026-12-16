import 'server-only'
import type { User } from '@supabase/supabase-js'
import { getPortalPinSession } from '@/lib/pin-auth'
import { viewAsIdentity } from '@/lib/portal/view-as'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import type { Person } from './types'

type Organization = { id: string; name: string; slug: string }
type Database = ReturnType<typeof createAdminClient>
type Denied = { ok: false; status: number; error: string }
export type OnboardingAccess = {
  ok: true
  db: Database
  platform: boolean
  admin: boolean
  actor: Person
  org: Organization
  participants: Person[]
  pinCampaignIds?: string[]
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const roles = new Set(['owner', 'admin', 'manager', 'viewer'])
const forbidden: Denied = {ok: false, status: 403, error: 'Organization access is required for onboarding.'}

async function realAccount() {
  if (await viewAsIdentity()) return null
  const auth = await createClient({ignoreViewAs: true})
  const {data: {user}} = await auth.auth.getUser()
  const db = createAdminClient()
  if (!user) return {db, user: null, platform: false}
  const {data, error} = await db.from('platform_admins').select('user_id')
    .eq('user_id', user.id).eq('is_active', true).maybeSingle()
  if (error) throw error
  return {db, user, platform: !!data}
}

export async function listOnboardingOrganizations(): Promise<Organization[]> {
  const account = await realAccount()
  if (!account?.platform) throw new Error('Platform administrator access is required.')
  const organizations: Organization[] = []
  const size = 250
  for (;;) {
    const {data, error} = await account.db.from('organizations').select('id,name,slug')
      .eq('is_active', true).order('name').order('id').range(organizations.length, organizations.length + size - 1)
    if (error || !data) throw new Error('Unable to load organizations.')
    organizations.push(...data)
    if (data.length < size) return organizations
  }
}

// A display name can itself contain an email address. Keep it out of shared
// activity records and non-admin participant lists.
function displayName(value: unknown, fallback: string) {
  const name = typeof value === 'string' ? value.trim() : ''
  return name && !name.includes('@') ? name.slice(0, 100) : fallback
}

function userPerson(user: User, role: string): Person {
  const fallback = role === 'platform' ? 'Platform administrator' : 'Organization member'
  return {
    id: 'user:' + user.id, role, email: user.email || '',
    name: displayName(user.user_metadata?.full_name || user.user_metadata?.name, fallback),
  }
}

async function roster(db: Database, organizationId: string, actor: Person, admin: boolean) {
  const [members, pins] = await Promise.all([
    db.from('organization_members').select('user_id,role').eq('organization_id', organizationId),
    db.from('portal_pin_credentials').select('id,display_name,email,role')
      .eq('organization_id', organizationId).eq('active', true).eq('access_status', 'approved'),
  ])
  if (members.error || pins.error) throw new Error('Unable to load the organization team.')
  const people: Person[] = [actor]
  for (const pin of pins.data || []) {
    if (!roles.has(pin.role) || actor.id === 'pin:' + pin.id) continue
    people.push({
      id: 'pin:' + pin.id, role: pin.role, email: pin.email || '',
      name: displayName(pin.display_name, 'Organization member'),
    })
  }

  // Resolve only verified members of this organization. Never enumerate the
  // global auth directory, including when a PIN session has no Supabase user.
  const rows: {user_id: string; role: string}[] = members.data || []
  for (let i = 0; i < rows.length; i += 5) {
    const group = await Promise.all(rows.slice(i, i + 5).map(async member => {
      if (!roles.has(member.role) || actor.id === 'user:' + member.user_id) return null
      const {data, error} = await db.auth.admin.getUserById(member.user_id)
      if (error || !data.user || data.user.id !== member.user_id) return null
      return userPerson(data.user, member.role)
    }))
    for (const person of group) if (person) people.push(person)
  }
  return people.map(person => admin ? person : {...person, email: ''})
}

export async function getOnboardingAccess(
  organizationId: string,
  rosterFor: 'all' | 'platform' | 'none' = 'all',
): Promise<OnboardingAccess | Denied> {
  if (typeof organizationId !== 'string' || !uuid.test(organizationId)) {
    return {ok: false, status: 400, error: 'Choose a valid organization.'}
  }
  organizationId = organizationId.toLowerCase()
  try {
    const account = await realAccount()
    if (!account) return {ok: false, status: 403, error: 'Exit View As before using onboarding.'}
    const {db, user, platform} = account
    let actor: Person | undefined
    let pinCampaignIds: string[] | undefined
    if (user && platform) {
      actor = userPerson(user, 'platform')
    } else if (user) {
      // Collection grants never establish organization membership.
      const {data, error} = await db.from('organization_members').select('role')
        .eq('organization_id', organizationId).eq('user_id', user.id).maybeSingle()
      if (error) throw error
      if (data && roles.has(data.role)) actor = userPerson(user, data.role)
    }
    if (!actor) {
      const pin = await getPortalPinSession({includeCollectionAccess: true})
      if (!user && !pin) return {ok: false, status: 401, error: 'Sign in to access onboarding.'}
      if (!pin || pin.delegated || pin.mustChangePin || pin.sessionId === 'view-as' ||
          pin.homeOrganizationId !== organizationId || pin.organizationId !== organizationId) return forbidden
      const {data, error} = await db.from('portal_pin_credentials').select('id,display_name,email,role')
        .eq('organization_id', organizationId).eq('id', pin.credentialId).eq('active', true)
        .eq('access_status', 'approved').eq('must_change_pin', false).maybeSingle()
      if (error) throw error
      if (!data || !roles.has(data.role)) return forbidden
      // getPortalPinSession has already resolved this credential's campaign
      // grants for the home organization. An empty array means no grants.
      pinCampaignIds = pin.campaignIds ?? undefined
      actor = {
        id: 'pin:' + data.id, role: data.role, email: data.email || '',
        name: displayName(data.display_name, 'Organization member'),
      }
    }

    const {data: org, error} = await db.from('organizations').select('id,name,slug')
      .eq('id', organizationId).eq('is_active', true).maybeSingle()
    if (error) throw error
    if (!org) return {ok: false, status: 404, error: 'Organization unavailable.'}
    const admin = platform || actor.role === 'admin' || actor.role === 'owner'
    const needsRoster = rosterFor === 'all' || (rosterFor === 'platform' && platform)
    const participants = needsRoster
      ? await roster(db, organizationId, actor, admin)
      : [admin ? actor : {...actor, email: ''}]
    return {ok: true, db, platform, admin, actor, org, participants, pinCampaignIds}
  } catch {
    return {ok: false, status: 503, error: 'Unable to confirm onboarding access. Please try again.'}
  }
}

// The caller supplies activity summaries, never private answers or file contents.
// Both dispatch queues claim NULL timestamps. Set both on the original insert so
// neither an email nor a browser push can race the in-app notification.
export async function notifyOnboarding(access: OnboardingAccess, title: string, message: string) {
  try {
    const now = new Date().toISOString()
    const {error} = await access.db.from('portal_notification_events').insert({
      organization_id: access.org.id, campaign_id: null,
      event_key: 'onboarding:' + access.org.id + ':' + crypto.randomUUID(),
      category: 'campaign_milestones',
      title: title.trim().slice(0, 120), body: message.trim().slice(0, 400),
      href: '/portal/onboarding?org=' + encodeURIComponent(access.org.id),
      processed_at: now, email_enqueued_at: now,
    })
    if (error) throw error
  } catch {
    // Onboarding changes have already committed. Do not encourage a duplicate save.
    console.warn('An onboarding notification could not be added to the portal inbox.')
  }
}
