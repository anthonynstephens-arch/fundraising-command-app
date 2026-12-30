'use client'

import { useId } from 'react'
import type { Context, Step } from '@/lib/onboarding/types'
import './answers.css'

type Props = {
  data: Context
  step: Step
  values: Record<string, string>
  set: (key: string, value: string) => void
  disabled: boolean
  hasDesigns?: boolean
}

type Options = {
  optional?: boolean
  hint?: string
  type?: 'text' | 'email' | 'tel' | 'url' | 'date'
  autoComplete?: string
}

const limit = 2000
const slugPattern = /^[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?$/

function storeName(raw: string) {
  return raw.trim().toLowerCase().replace(/^(?:https?:)?\/\//, '').replace(/^www\./, '')
    .split(/[./:?#]/, 1)[0].replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 63)
}

export default function Answers({ data, step, values, set, disabled, hasDesigns }: Props) {
  const prefix = useId()
  const id = (key: string) => prefix + '-' + key
  const value = (key: string) => values[key] ?? ''
  const mark = (optional = false) => optional
    ? <span className="oa-optional">Optional</span>
    : <span className="oa-required" aria-hidden="true"> *</span>

  function field(key: string, label: string, options: Options = {}, rows?: number) {
    const { optional, hint, type = 'text', autoComplete } = options
    const bind = {
      id: id(key), name: key, value: value(key), disabled, required: !optional,
      maxLength: limit, autoComplete, 'aria-describedby': hint ? id(key + '-hint') : undefined
    }
    return <div className="oa-field" key={key}>
      <label htmlFor={id(key)}>{label}{mark(optional)}</label>
      {hint && <div className="oa-hint" id={id(key + '-hint')}>{hint}</div>}
      {rows
        ? <textarea {...bind} rows={rows} onChange={e => set(key, e.currentTarget.value)} />
        : <input {...bind} type={type} onChange={e => set(key, e.currentTarget.value)} />}
      {rows && !disabled && value(key).length > limit - 200 &&
        <span className="oa-count">{limit - value(key).length} characters left</span>}
    </div>
  }

  function choices(key: string, question: string, choices: [string, string, string][]) {
    return <fieldset className="oa-choices" disabled={disabled}>
      <legend>{question}{mark()}</legend>
      <div className="oa-options">
        {choices.map(([option, label, hint]) =>
          <label className="oa-option" key={option}>
            <input type="radio" name={key} value={option} disabled={disabled} required
              checked={value(key) === option} onChange={() => set(key, option)} />
            <span><strong>{label}</strong><span className="oa-hint">{hint}</span></span>
          </label>)}
      </div>
    </fieldset>
  }

  function domain(key: 'vanity' | 'backup', label: string) {
    const slug = value(key)
    const invalid = Boolean(slug && !slugPattern.test(slug))
    return <div className="oa-field" key={key}>
      <label htmlFor={id(key)}>{label}{mark(key === 'backup')}</label>
      <div className="oa-domain" data-invalid={invalid}>
        <span aria-hidden="true">www.</span>
        <input id={id(key)} name={key} required={key === 'vanity'} disabled={disabled}
          autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={63}
          pattern={slugPattern.source.slice(1, -1)} value={slug} placeholder="your-name"
          aria-invalid={invalid} aria-describedby={id('domain-help') + ' ' + id(key + '-preview')}
          onChange={e => set(key, storeName(e.currentTarget.value))}
          onPaste={e => {
            // Extract the name before maxLength clips a long URL.
            const pasted = e.clipboardData.getData('text')
            if (/[./:?#]/.test(pasted)) {
              e.preventDefault()
              set(key, storeName(pasted))
            }
          }} />
        <span aria-hidden="true">.store</span>
      </div>
      <output className="oa-preview" id={id(key + '-preview')} htmlFor={id(key)} aria-live="polite">
        {invalid ? 'Start and end the name with a letter or number.' : slug && <>Preview <b>www.{slug}.store</b></>}
      </output>
    </div>
  }

  function fields() {
    switch (step.kind) {
      case 'profile':
        return <div className="oa-pairs">
          {field('contact', 'Primary contact', { autoComplete: 'name', hint: 'Who should we contact about the store?' })}
          {field('email', 'Contact email', { type: 'email', autoComplete: 'email', hint: 'Primary email for questions about this store.' })}
          {field('phone', 'Phone number', { type: 'tel', autoComplete: 'tel', optional: true })}
          {field('website', 'Organization website', { type: 'url', autoComplete: 'url', optional: true, hint: 'Include https:// in the address.' })}
        </div>
      case 'team':
        return field('contacts', 'Who needs access?', {
          hint: 'List one person per line with their name, email, role and requested access, such as full admin, financials or design.'
        }, 5)
      case 'domain':
        return <>
          <div className="oa-hint" id={id('domain-help')}>Enter up to 63 letters, numbers or hyphens, or paste a web address. We’ll check availability before confirming the name.</div>
          {domain('vanity', 'Preferred store address')}
          {domain('backup', 'Backup address')}
        </>
      case 'artwork':
        return <>
          <label className="oa-option">
            <input type="checkbox" name="existing" value="yes" disabled={disabled} required={!step.files.length}
              checked={value('existing') === 'yes'} onChange={e => set('existing', e.currentTarget.checked ? 'yes' : '')} />
            <span><strong>Use the approved artwork we already provided</strong>
              <span className="oa-hint">Choose this option or provide at least one logo file for the store.</span>
            </span>
          </label>
          {field('guidance', 'Logo usage instructions', {
            optional: true, hint: 'Tell us which versions to use on light and dark garments and where each logo should appear.'
          }, 3)}
        </>
      case 'designer':
        return <>
          {choices('choice', 'Can customers design their own items?', [
            ['yes', 'Yes, use approved logos', 'Customers can customize eligible items with the logos you approve.'],
            ['no', 'Keep fixed designs', 'Customers choose from finished designs only.'],
            ['discuss', 'Discuss first', 'Review the options with our team before deciding.']
          ])}
          {field('logoNotes', 'Designer logo preferences', {
            optional: true, hint: 'Which approved logos, colors or placements should customers be able to choose?'
          }, 3)}
        </>
      case 'merchandise':
        if (data.org.slug === 'macac' && hasDesigns) return field('selection', 'Product review notes', {
          optional: true, hint: 'Your team can see the saved designs and prices above. Add any requests for changes here.'
        }, 3)
        return field('selection', 'Merchandise and pricing', {
          hint: 'List the products, colors and sizes you want to offer. Include preferred selling prices if known.'
        }, 5)
      case 'funding':
        if (data.org.slug === 'macac') return field('terms', 'Confirm the markup split', {
          hint: 'Confirm the 75% share for MACAC and 25% for processing and platform fees, or note any questions about pricing.'
        }, 4)
        return field('terms', 'Proposed fundraising terms', {
          hint: 'Describe the amount per item or percentage of sales you’d like to raise, and any product exceptions.'
        }, 4)
      case 'finance':
        return <>
          <div className="oa-notice">
            <strong>Keep banking details private</strong>
            <span>Enter contact information only. Use Payment Preferences for banking setup. Never share account numbers, routing numbers or passwords here.</span>
          </div>
          <div className="oa-pairs">
            {field('paymentContact', 'Payout contact name', { autoComplete: 'off' })}
            {field('paymentEmail', 'Payout contact email', { type: 'email', autoComplete: 'off' })}
          </div>
          <div className="oa-field">
            <label htmlFor={id('frequency')}>Preferred reporting schedule{mark()}</label>
            <select name="frequency" id={id('frequency')} required disabled={disabled}
              value={value('frequency')} onChange={e => set('frequency', e.currentTarget.value)}>
              <option value="" disabled>Choose a schedule</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="other">Other schedule (discuss with our team)</option>
            </select>
          </div>
        </>
      case 'conference':
        return field('scope', 'Special collection details', {
          hint: 'Include the event, date, items, additional logos and any ordering or delivery deadlines.'
        }, 5)
      case 'agreement': {
        const pdf = step.files.filter(file => file.official && file.type === 'application/pdf')
          .sort((a, b) => b.at.localeCompare(a.at))[0]
        if (!pdf) return <div className="oa-notice">You can sign once our team provides the agreement PDF.</div>
        return <>
          {field('signer', 'Authorized signer’s full name', {
            autoComplete: 'off', hint: 'Review the agreement and type your full name. Your signature is recorded when you submit this step.'
          })}
          <label className="oa-option">
            <input type="checkbox" name="consent" value="yes" required disabled={disabled}
              checked={value('consent') === 'yes'} onChange={e => set('consent', e.currentTarget.checked ? 'yes' : '')} />
            <span>I am authorized to sign for {data.org.name}. I have read and agree to the terms in <strong>{pdf.name}</strong>. By submitting, I intend my typed name to serve as my electronic signature.</span>
          </label>
        </>
      }
      case 'preview':
        return choices('decision', 'Is the storefront ready?', [
          ['approve', 'Approve the preview', 'The products, pricing and artwork look right.'],
          ['changes', 'Request changes', 'Describe what needs to change in the notes below.']
        ])
      case 'launch':
        return field('preferredDate', 'Preferred launch date', {
          type: 'date', hint: 'Choose your target date. We’ll confirm timing after the storefront is approved.'
        })
      case 'custom':
        return field('response', 'Your response', { hint: 'Include the details requested for this task.' }, 4)
    }
  }

  return <div className="fc-onboard-answers">
    {fields()}
    {step.kind !== 'finance' && step.kind !== 'agreement' &&
      field('notes', step.kind === 'preview' && value('decision') === 'changes' ? 'Requested changes' : 'Additional notes', { optional: step.kind !== 'preview' || value('decision') !== 'changes' }, 2)}
  </div>
}
