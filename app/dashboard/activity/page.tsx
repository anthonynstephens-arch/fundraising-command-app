import ActivityDetails from '@/components/activity/ActivityDetails'
import { notFound } from 'next/navigation'
import { canReadActivity } from '@/lib/activity/owner'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const pageSize = 100
const eventLabels: Record<string, string> = {
  storefront_view:'Storefront page view',
  storefront_action:'Storefront action',
  sign_in: 'Sign-in',
  page_view: 'Page view',
  download: 'Download',
  request: 'Portal request',
  storefront_sign_in: 'Storefront sign-in',
}
const loginLabels: Record<string, string> = { player:'Players', visitor:'Store visitor', account: 'Account', pin: 'PIN', storefront_badge: 'Storefront badge', storefront_password:'Store password' }
const detroitTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Detroit',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'short',
})
const cellStyle = { padding: 10, borderTop: '1px solid #ddd', overflowWrap: 'anywhere' } as const

function searchPattern(value: string) {
  return '%' + value.trim().slice(0, 100).replace(/[\\%_]/g, '\\$&') + '%'
}

function parseDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? date : null
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  if (!await canReadActivity()) notFound()

  const params = Object.fromEntries(
    Object.entries(await searchParams).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
  const page = /^\d+$/.test(params.page ?? '') ? Math.min(100000, Number(params.page)) : 0
  const db = createAdminClient()
  const { data: organizations, error: organizationError } = await db.from('organizations').select('id,name').order('name')
  const organizationNames = new Map(organizations?.map(({ id, name }) => [id, name]))
  const organization = organizationNames.has(params.organization) ? params.organization : ''
  const kind = Object.hasOwn(eventLabels, params.kind) ? params.kind : ''
  const login = Object.hasOwn(loginLabels, params.login) ? params.login : ''
  let query = db.from('portal_activity_log')
    .select('id,created_at,actor_id,actor_name,auth_type,organization_id,kind,path,detail,context,source,request_meta', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })

  if (params.user?.trim()) query = query.ilike('actor_name', searchPattern(params.user))
  if (params.path?.trim()) query = query.ilike('path', searchPattern(params.path))
  if (params.detail?.trim()) query = query.ilike('detail', searchPattern(params.detail))
  if(params.ip?.trim())query=query.eq('request_meta->>ip',params.ip.trim().slice(0,45))
  if(['Mobile','Tablet','Desktop','Bot'].includes(params.device))query=query.eq('request_meta->>device',params.device)
  if (kind) query = query.eq('kind', kind)
  if(login==='player') query=query.like('actor_id','player:%')
  else if(login==='storefront_badge') query=query.eq('auth_type',login).not('actor_id','like','player:%')
  else if (login) query = query.eq('auth_type', login)
  if (organization) query = query.eq('organization_id', organization)

  const from = parseDate(params.from)
  const to = parseDate(params.to)
  if (from) query = query.gte('created_at', from.toISOString())
  if (to) {
    to.setUTCDate(to.getUTCDate() + 1)
    query = query.lt('created_at', to.toISOString())
  }

  const { data, error, count } = await query.range(page * pageSize, (page + 1) * pageSize - 1)
  const link = (nextPage: number) => '?' + new URLSearchParams({ ...params, page: String(nextPage) })

  return (
    <section>
      <h1>Activity Log</h1>
      <p>Private to Anthony. Event times are shown in Detroit time.</p>
      <p>Page views and downloads are browser-reported. Request entries show HTTP outcomes. Shared PIN activity is attributed to the PIN name. Locations are approximate IP estimates. Device and browser details are reported by the client.</p>
      <form style={{ display: 'flex', alignItems: 'end', gap: 12, flexWrap: 'wrap', marginBottom: 24 }}>
        <label>User <input name="user" defaultValue={params.user} placeholder="Name, email, or PIN name" /></label>
        <label>Activity <select name="kind" defaultValue={kind}>
          <option value="">All activity</option>
          {Object.entries(eventLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Sign-in <select name="login" defaultValue={login}>
          <option value="">All sign-ins</option>
          {Object.entries(loginLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {organizationError ? <span>Organization filter unavailable.</span> : <label>Organization <select name="organization" defaultValue={organization}>
          <option value="">All organizations</option>
          {organizations?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>}
        <label>Page path <input name="path" defaultValue={params.path} placeholder="/portal" /></label>
        <label>Event details <input name="detail" defaultValue={params.detail} placeholder="Filename, API path, or HTTP status" /></label>
        <label>IP address <input name="ip" defaultValue={params.ip} placeholder="Exact IP address"/></label><label>Device <select name="device" defaultValue={params.device||''}><option value="">All devices</option>{['Mobile','Tablet','Desktop','Bot'].map(d=><option key={d}>{d}</option>)}</select></label>
        <label>From (UTC) <input type="date" name="from" defaultValue={params.from} /></label>
        <label>To (UTC) <input type="date" name="to" defaultValue={params.to} /></label>
        <button>Apply filters</button>
        <a href="/dashboard/activity">Clear filters</a>
        <a href="/dashboard/activity?organization=9434cfa4-934a-40da-ac52-88be9f4cc33f&amp;kind=request&amp;detail=MACAC+access">MACAC access requests</a>
      </form>
      {error ? <p role="alert">Unable to load activity. Please retry.</p> : <>
        <p>{data?.length ? `Showing ${page * pageSize + 1}–${page * pageSize + data.length} of ${count ?? 0} matching events` : 'No activity recorded for these filters.'}</p>
        {!!data?.length && <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 920, textAlign: 'left' }}>
            <thead><tr>
              {['When', 'User', 'Organization', 'Activity', 'Page', 'Event details', 'Collection context','Device, network & location'].map(heading =>
                <th key={heading} scope="col" style={{ padding: 10 }}>{heading}</th>,
              )}
            </tr></thead>
            <tbody>{data.map(row => (
              <tr key={row.id} style={{ verticalAlign: 'top' }}>
                <td style={cellStyle}><time dateTime={row.created_at}>{detroitTime.format(new Date(row.created_at))}</time></td>
                <td style={cellStyle}>{row.actor_name}<br /><small>{row.actor_id.startsWith('player:')?'Players':loginLabels[row.auth_type] ?? row.auth_type}</small></td>
                <td style={cellStyle}>{organizationNames.get(row.organization_id) ?? row.organization_id ?? '—'}</td>
                <td style={cellStyle}>{eventLabels[row.kind] ?? row.kind}<br /><small>{row.source === 'browser' ? 'Browser' : row.source === 'server' ? 'Server' : row.source}</small></td>
                <td style={cellStyle}><code>{row.path}</code></td>
                <td style={cellStyle}>{row.detail || '—'}</td>
                <td style={cellStyle}>{row.context || '—'}</td><td style={cellStyle}>{row.source==='server'&&row.organization_id==='9434cfa4-934a-40da-ac52-88be9f4cc33f'&&row.detail?.startsWith('MACAC access ·')?'Access workflow':<ActivityDetails meta={row.request_meta}/>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>}
        <nav aria-label="Activity log pages" style={{ display: 'flex', gap: 20, marginTop: 20 }}>
          {page > 0 && <a href={link(page - 1)}>← Newer</a>}
          {(count ?? 0) > (page + 1) * pageSize && <a href={link(page + 1)}>Older →</a>}
        </nav>
      </>}
    </section>
  )
}
