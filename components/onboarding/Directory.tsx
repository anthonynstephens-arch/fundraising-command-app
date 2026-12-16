'use client'

import Link from 'next/link'
import {useMemo, useState} from 'react'
import './directory.css'

type Entry = {
  id:string
  slug:string
  name:string
  review:number
  approved:number
  total:number
  launchDate:string
  enabled:boolean
  launchedAt:string
}

const filters = {
  all: 'All',
  review: 'Needs review',
  active: 'In progress',
  draft: 'Drafts',
  launched: 'Launched',
  unset: 'Not started',
} as const
type Filter = keyof typeof filters

function stage(entry:Entry): Exclude<Filter,'all'|'review'> {
  if (entry.launchedAt) return 'launched'
  if (!entry.total) return 'unset'
  return entry.enabled ? 'active' : 'draft'
}

function matches(entry:Entry, filter:Filter) {
  return filter === 'all' || (filter === 'review' ? entry.review > 0 : stage(entry) === filter)
}

function order(a:Entry, b:Entry) {
  return Number(b.slug === 'macac') - Number(a.slug === 'macac') ||
    b.review - a.review || Number(!!b.total) - Number(!!a.total) ||
    a.name.localeCompare(b.name, 'en-US', {numeric:true, sensitivity:'base'}) || a.id.localeCompare(b.id)
}

function launchLabel(entry:Entry) {
  const date = entry.launchedAt || entry.launchDate
  if (!date) return ''
  const day = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date+'T12:00:00Z' : date)
  if (!Number.isFinite(day.getTime())) return ''
  return day.toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'America/Detroit'})
}

export default function Directory({entries}:{entries:Entry[]}) {
  const [search,setSearch] = useState('')
  const [filter,setFilter] = useState<Filter>('all')
  const ordered = useMemo(()=>[...entries].sort(order), [entries])
  const query = search.trim().toLowerCase()
  const found = ordered.filter(entry => (entry.name+' '+entry.slug).toLowerCase().includes(query))
  const visible = found.filter(entry => matches(entry,filter))
  const waiting = entries.reduce((count,entry)=>count+entry.review,0)

  return <section className="fc-ob-directory" aria-labelledby="od-title">
    <header className="od-top">
      <div>
        <h1 id="od-title">Storefront onboarding</h1>
        <p>{waiting ? waiting+' '+(waiting===1?'task needs':'tasks need')+' your review.' : 'No tasks are waiting for review.'}</p>
      </div>
      <label className="od-search">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5" strokeLinecap="round"/>
        </svg>
        <input type="search" aria-label="Find an organization" placeholder="Find an organization" value={search} onChange={e=>setSearch(e.target.value)}/>
      </label>
    </header>
    <div className="od-filters" role="group" aria-label="Filter organizations">
      {(Object.keys(filters) as Filter[]).map(key=><button key={key} type="button" aria-pressed={key===filter} onClick={()=>setFilter(key)}>
        {filters[key]} <span>{found.filter(entry=>matches(entry,key)).length}</span>
      </button>)}
    </div>

    <p className="od-count" role="status">{visible.length} of {entries.length} {entries.length===1?'organization':'organizations'}</p>
    {visible.length>0 ? <>
      <div className="od-grid od-head" aria-hidden="true">
        <span>Organization</span><span>Status</span><span>Approved</span><span>For review</span><span>Launch</span><span/>
      </div>
      <ul>
        {visible.map(entry=>{
          const status = stage(entry)
          const macac = entry.slug==='macac'
          const date = launchLabel(entry)
          const action = entry.review ? 'Review' : entry.total ? 'Open' : 'Set up'
          return <li key={entry.id} className="od-grid od-row" data-macac={macac}>
            <div className="od-name">
              {macac && <small>MACAC | The Collection</small>}
              <strong>{entry.name}</strong>
            </div>
            <span className="od-stage" data-status={status}>{status==='draft'?'Draft':filters[status]}</span>
            <div className="od-progress">
              {entry.total ? <>
                <span>{entry.approved} of {entry.total}<span className="od-mobile"> approved</span></span>
                <progress aria-label={'Approved tasks for '+entry.name} value={entry.approved} max={entry.total}/>
              </> : <span>No checklist</span>}
            </div>
            <span className="od-review" data-waiting={entry.review>0}>{entry.review}<span className="od-mobile"> for review</span></span>
            <div className="od-date">
              <small>{entry.launchedAt?'Launched':'Target'}</small>
              {date ? <time dateTime={entry.launchedAt||entry.launchDate}>{date}</time> : 'Not set'}
            </div>
            <Link prefetch={false} href={'/dashboard/onboarding?org='+encodeURIComponent(entry.id)}
              className="od-action" aria-label={action+' onboarding for '+entry.name}>{action}</Link>
          </li>
        })}
      </ul>
    </> : <div className="od-empty">
      <h2>{entries.length ? 'No organizations match' : 'No organizations yet'}</h2>
      {entries.length ? <button type="button" onClick={()=>{setSearch('');setFilter('all')}}>Clear search and filters</button>
        : <Link href="/dashboard/organizations">Manage organizations</Link>}
    </div>}
  </section>
}
