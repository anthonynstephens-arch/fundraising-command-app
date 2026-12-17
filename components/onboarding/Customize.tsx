'use client'

import { useId, useState, type FormEvent } from 'react'
import { types, type Change, type Context, type Kind, type Spec, type Step } from '@/lib/onboarding/types'
import { isMacacAgreement, macacSigningPath } from '@/lib/onboarding/workflow'
import './customize.css'

type Props = { data: Context; change: Change; busy: boolean; onDone: (saved:boolean) => void; onEdit?:()=>void }
const kinds = Object.keys(types) as Kind[]
const maxSteps = 40
const campaignTasks: Kind[] = ['merchandise', 'funding', 'preview', 'launch']

// Progress belongs to the server. Keep it out of the editable draft and save payload.
function spec({ id, kind, title, instructions, assignee, assigneeId, required, due, link }: Spec): Spec {
  return { id, kind, title, instructions, assignee, assigneeId, required, due, link }
}

function unstarted(step?: Step) {
  return !step || (step.state === 'open' && !step.submittedAt && !step.approvedAt && !step.signature
    && !step.files.length && !step.comments.length && !Object.keys(step.answers).length)
}

function validLink(step: Spec) {
  const link = step.link.trim()
  if (!link) return true
  if (/[\s\\]/.test(link)) return false
  if (step.kind !== 'finance' && /^\/(?!\/)/.test(link)) return true
  if (!/^https:\/\/[^/]/i.test(link) || (step.kind === 'finance' && /[?#]/.test(link))) return false
  try {
    const url = new URL(link)
    return !url.username && !url.password
  } catch { return false }
}

function Chevron({ up = false }: { up?: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d={up ? 'M5 12.5 10 7.5 15 12.5' : 'M5 7.5 10 12.5 15 7.5'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}

export default function Customize(props: Props) {
  if (!props.data.platform) return null
  return <Editor key={props.data.org.id} {...props}/>
}

function Editor({ data, change, busy, onDone, onEdit }: Props) {
  const { org, plan, campaigns, participants } = data
  const prefix = useId()
  const [draft, setDraft] = useState(() => ({
    title: plan.title, welcome: plan.welcome, launchDate: plan.launchDate, enabled: plan.enabled,
    campaignId: plan.campaignId, steps: plan.steps.map(spec),
  }))
  const [expanded, setExpanded] = useState('')
  const [kind, setKind] = useState<Kind>('custom')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const { steps } = draft
  const original = new Map(plan.steps.map(step => [step.id, step]))
  const campaignChanged = plan.campaignId !== draft.campaignId
  const available = kinds.filter(k => k === 'custom' || !steps.some(step => step.kind === k))
  const full = steps.length >= maxSteps
  const disabled = busy || saving

  function update(fields: Partial<typeof draft>) {
    onEdit?.()
    setDraft(d => ({ ...d, ...fields }))
    setError('')
  }
  function edit(id: string, patch: Partial<Omit<Spec, 'kind' | 'id'>>) {
    update({ steps: steps.map(step => step.id === id ? { ...step, ...patch } : step) })
  }
  function focus(id: string) {
    requestAnimationFrame(() => document.getElementById(prefix + id)?.focus())
  }
  function add() {
    if (full || !available.includes(kind)) return
    const previous = kind !== 'custom' && plan.steps.find(step => step.kind === kind)
    const step = previous ? spec(previous) : {
      id: crypto.randomUUID(), kind, title: kind === 'custom' ? '' : types[kind],
      instructions: '', assignee: '', assigneeId: '', due: '', link: '', required: true,
    }
    update({ steps: [...steps, step] })
    setKind('custom')
    setExpanded(step.id)
    focus(step.id + '-title')
    setAnnouncement('Task ' + (steps.length + 1) + ' added.')
  }
  function remove(index: number) {
    const step = steps[index]
    if (steps.length < 2 || isMacacAgreement(org.id, step) || !unstarted(original.get(step.id))) return
    const next = steps.filter(s => s.id !== step.id)
    update({ steps: next })
    setExpanded('')
    focus((next[index] ?? next[index - 1]).id)
    setAnnouncement('Task ' + (index + 1) + ' removed.')
  }
  function move(index: number, by: number) {
    const next = [...steps]
    const [step] = next.splice(index, 1)
    next.splice(index + by, 0, step)
    update({ steps: next })
    setAnnouncement((step.title || 'Task') + ' moved to position ' + (index + by + 1) + ' of ' + steps.length + '.')
    if (index + by === 0 || index + by === steps.length - 1) focus(step.id)
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    if (!draft.title.trim()) {
      setError('Enter a checklist title.')
      focus('-title')
      return
    }
    if (!steps.length || steps.length > maxSteps) {
      setError('Include between 1 and 40 tasks.')
      return
    }
    if (draft.campaignId && !campaigns.some(c => c.id === draft.campaignId)) {
      setError('The selected campaign is unavailable. Choose another campaign or select “Choose later”.')
      focus('-campaign')
      return
    }
    for (const [index, task] of steps.entries()) {
      if (task.assigneeId && !participants.some(p => p.id === task.assigneeId)) {
        setError('For task ' + (index + 1) + ', choose an active participant or clear the assignment.')
        setExpanded(task.id)
        focus(task.id + '-assignee')
        return
      }
      const titleMissing = !task.title.trim()
      if (!titleMissing && validLink(task)) continue
      const hint = task.kind === 'finance'
        ? 'use a provider’s HTTPS setup link without credentials, query parameters or fragments.'
        : 'use an HTTPS link or a local path starting with one slash.'
      setError('For task ' + (index + 1) + ', ' + (titleMissing ? 'enter a title.' : hint))
      setExpanded(task.id)
      focus(task.id + (titleMissing ? '-title' : '-link'))
      return
    }
    setError('')
    setSaving(true)
    try {
      const { title, welcome, launchDate, enabled, campaignId } = draft
      const saved = await change('configure', {
        title: title.trim(), welcome: welcome.trim(), launchDate, enabled, campaignId,
        steps: steps.map(s => ({ ...s, title: s.title.trim(), instructions: s.instructions.trim(),
          assignee: s.assignee.trim(), link: s.link.trim() })),
      })
      if (saved) onDone(true)
      else setError('Changes could not be saved. Your edits are still here.')
    } catch {
      setError('Could not save the checklist. Please try again.')
    } finally { setSaving(false) }
  }

  return <form className="fc-ob-customize" onSubmit={save} aria-label="Customize onboarding" aria-busy={disabled}>
    <fieldset disabled={disabled}>
      <div className="oc-header">
        <div><h2>Customize onboarding</h2><p>{org.name}</p></div>
        <label className="oc-check"><input type="checkbox" checked={draft.enabled} onChange={e => update({ enabled: e.target.checked })}/>Show checklist to organization</label>
      </div>

      <div className="oc-fields">
        <label className="oc-full">Checklist title
          <input id={prefix + '-title'} required maxLength={100} value={draft.title} onChange={e => update({ title: e.target.value })}/>
        </label>
        <label className="oc-full">Welcome message
          <textarea maxLength={500} rows={3} value={draft.welcome} onChange={e => update({ welcome: e.target.value })}/>
        </label>
        <label>Target launch date
          <input type="date" max="9999-12-31" value={draft.launchDate} onChange={e => update({ launchDate: e.target.value })}/>
        </label>
        <label>Campaign to launch
          <select id={prefix + '-campaign'} disabled={!!plan.launchedAt} value={draft.campaignId} onChange={e => update({ campaignId: e.target.value })}>
            <option value="">Choose later</option>
            {draft.campaignId && !campaigns.some(c => c.id === draft.campaignId) && <option disabled value={draft.campaignId}>Unavailable campaign</option>}
            {campaigns.map(c => <option key={c.id} value={c.id}>{c.name} ({c.status})</option>)}
          </select>
        </label>
      </div>
      <p className="oc-note">{plan.launchedAt ? 'The campaign is locked because this store has launched.'
        : 'Choose a draft or active campaign for a future launch. Launch is a separate action.'}</p>
      {campaignChanged && plan.steps.some(s => campaignTasks.includes(s.kind) && s.state !== 'open') &&
        <p className="oc-alert">Switching campaigns reopens merchandise, fundraising, preview and launch tasks for review.</p>}

      <div className="oc-task-heading">
        <h3>Checklist tasks</h3>
        <span>{steps.length} of {maxSteps}</span>
      </div>
      <p className="oc-note">Open a task to edit it. Use the arrows to change the order.</p>
      <ol className="oc-list">
        {steps.map((step, index) => {
          const old = original.get(step.id)
          const open = expanded === step.id
          const approved = old?.state === 'approved'
          const managedAgreement = isMacacAgreement(org.id, step)
          const reviewed = !managedAgreement && (approved || old?.state === 'review')
          const reopens = reviewed && (old.title !== step.title.trim() || old.instructions !== step.instructions.trim()
            || old.link !== step.link.trim() || (campaignChanged && campaignTasks.includes(step.kind)))
          const owner = participants.find(p => p.id === step.assigneeId)
          const assignment = owner?.name || owner?.email || step.assignee
          const title = step.title.trim() || 'Untitled task'
          const rowId = prefix + step.id
          const finance = step.kind === 'finance'
          const patch = (values: Partial<Omit<Spec, 'id' | 'kind'>>) => edit(step.id, values)
          return <li key={step.id} className="oc-row" data-open={open}>
            <div className="oc-summary">
              <button type="button" id={rowId} className="oc-toggle" aria-expanded={open} aria-controls={rowId + '-fields'} onClick={() => setExpanded(open ? '' : step.id)}>
                <span className="oc-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="oc-caption">
                  <strong>{title}</strong>
                  <span>{[step.required ? 'Required' : 'Optional', assignment, step.due && 'Due ' + step.due, reopens ? 'Reopens for review' : approved && 'Approved'].filter(Boolean).join(' · ')}</span>
                </span>
                <Chevron up={open}/>
              </button>
              <div className="oc-sort">
                <button type="button" aria-label={'Move ' + title + ' up'} disabled={index === 0} onClick={() => move(index, -1)}><Chevron up/></button>
                <button type="button" aria-label={'Move ' + title + ' down'} disabled={index === steps.length - 1} onClick={() => move(index, 1)}><Chevron/></button>
              </div>
            </div>
            <div hidden={!open} id={rowId + '-fields'}>
              {open && <div className="oc-details">
                <div className="oc-between">
                  <span className="oc-kind">{types[step.kind]}</span>
                  <label className="oc-check"><input type="checkbox" checked={step.required} disabled={managedAgreement} onChange={e => patch({ required: e.target.checked })}/>Required task</label>
                </div>
                {reviewed && <p className="oc-alert">Changing this {approved ? 'approved' : 'submitted'} task’s title, instructions or link reopens it for review.
                  {old.signature && ' The agreement will need a new signature.'}</p>}
                <div className="oc-fields">
                  <label className="oc-full">Task title
                    <input id={rowId + '-title'} required maxLength={100} value={step.title} onChange={e => patch({ title: e.target.value })}/>
                  </label>
                  <label className="oc-full">Instructions
                    <textarea rows={4} maxLength={1500} value={step.instructions} onChange={e => patch({ instructions: e.target.value })}/>
                  </label>
                  <label>Assign to
                    <select id={rowId + '-assignee'} value={step.assigneeId} onChange={e => patch({ assigneeId: e.target.value })}>
                      <option value="">No individual assigned</option>
                      {step.assigneeId && !owner && <option disabled value={step.assigneeId}>Former participant</option>}
                      {participants.map(p => <option key={p.id} value={p.id}>{[p.name, p.email, p.role].filter(Boolean).join(' · ')}</option>)}
                    </select>
                  </label>
                  <label>Role or team label
                    <input maxLength={100} value={step.assignee} placeholder="e.g. Treasurer" onChange={e => patch({ assignee: e.target.value })}/>
                  </label>
                  <p className="oc-full oc-note">Assigning a person grants access to this task and its replies. A label alone grants no access.
                    {managedAgreement ? ' Adanna Smith or Anthony Stephens can designate the second MACAC signer on the signing page. Assigning this task does not grant signing authority.' : step.kind === 'agreement' && ' Only an organization owner or admin can sign.'}
                    {step.kind === 'preview' && ' An organization member must approve the preview.'}</p>
                  <label>Due date
                    <input type="date" max="9999-12-31" value={step.due} onChange={e => patch({ due: e.target.value })}/>
                  </label>
                  {managedAgreement ? <div><a href={macacSigningPath} target="_blank" rel="noopener noreferrer">Open signing page</a></div> : <label>{finance ? 'Provider setup link (optional)' : 'Resource link (optional)'}
                    <input id={rowId + '-link'} inputMode="url" autoComplete="off" maxLength={500} aria-describedby={rowId + '-hint'} aria-invalid={!validLink(step)} value={step.link} placeholder={finance ? 'https://…' : 'https://… or /portal/…'} onChange={e => patch({ link: e.target.value })}/>
                  </label>}
                </div>
                {managedAgreement ? <p className="oc-note">All three signatures are required before launch. Checklist edits leave the agreement and signatures unchanged.</p> : <>
                <p id={rowId + '-hint'} className={finance ? 'oc-alert' : 'oc-note'}>{finance
                  ? 'Use the provider’s public HTTPS setup page. Leave out credentials, one-time tokens, query parameters and fragments.'
                  : 'Use an HTTPS link or a local path starting with a single slash.'}</p>
                {unstarted(old) && steps.length > 1
                  ? <button className="oc-remove" type="button" onClick={() => remove(index)}>Remove task</button>
                  : <p className="oc-note">{steps.length === 1 ? 'Keep at least one task in the checklist.' : 'This task has activity and must stay on the checklist.'}</p>}
                </>}
              </div>}
            </div>
          </li>
        })}
      </ol>

      <div className="oc-add">
        <label>Task type
          <select value={kind} disabled={full} onChange={e => setKind(e.target.value as Kind)}>
            {available.map(k => <option key={k} value={k}>{types[k]}</option>)}
          </select>
        </label>
        <button className="oc-button" type="button" disabled={full} onClick={add}>+ Add task</button>
      </div>
      <p className="oc-note">{full ? 'The checklist has reached its 40-task limit.' : 'Each preset can appear once. Add custom tasks for additional steps.'}</p>
      <span role="status" className="oc-sr">{announcement}</span>

      <div className="oc-actions">
        {error && <p role="alert">{error}</p>}
        <button className="oc-button" type="button" onClick={()=>onDone(false)}>Cancel</button>
        <button className="oc-button oc-primary" type="submit">{saving ? 'Saving…' : 'Save changes'}</button>
      </div>
    </fieldset>
  </form>
}

