import Link from 'next/link'
import type {onboardingSummary} from '@/lib/onboarding/server'
import './onboarding-progress.css'

type Props = {
  summary: NonNullable<Awaited<ReturnType<typeof onboardingSummary>>>
  organizationId: string
  campaignId: string
}

function plannedDate(value: string) {
  if (!value) return ''
  const day = new Date(value.slice(0,10) + 'T12:00:00Z')
  if (!Number.isFinite(day.getTime())) return ''
  return day.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
}

export default function OnboardingProgress({summary,organizationId,campaignId}: Props) {
  const query = new URLSearchParams({org:organizationId,campaign:campaignId})
  const date = plannedDate(summary.launchDate)
  const {approved,total} = summary
  const complete = total > 0 && approved >= total

  return <section className="fc-onboarding-progress" aria-labelledby="fc-onboarding-title">
    <div className="fc-onboarding-copy">
      <div className="fc-onboarding-meta">
        <strong>Onboarding</strong>
        {summary.phase && <span>{summary.phase}</span>}
        {date && <span>Target launch · {date}</span>}
      </div>
      <h2 id="fc-onboarding-title">{summary.title || 'Store launch checklist'}</h2>
      {summary.next && <p>{summary.next}</p>}
    </div>
    {total > 0 && <div className="fc-onboarding-meter">
      <span>{approved} of {total} approved</span>
      <progress max={total} value={approved} aria-label="Onboarding approvals"/>
    </div>}
    <Link href={'/portal/onboarding?'+query.toString()} prefetch={false}>
      {complete ? 'View onboarding' : 'Open onboarding'}
    </Link>
  </section>
}
