'use client'

import {useState, type FormEvent} from 'react'
import styles from './EmmettStoreGate.module.css'

function StoreHelp() {
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function sendRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setError('')
    setPending(true)
    try {
      const response = await fetch('/api/storefront/emmett/help', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: fields.get('name'), email: fields.get('email')}),
      })
      if (!response.ok) {
        const result = await response.json()
        setError(result.error || 'Could not send your request. Please try again.')
        return
      }
      setSent(true)
    } catch {
      setError('Could not send your request. Please try again.')
    } finally {
      setPending(false)
    }
  }

  if (sent) return <p className={styles.helpMessage} role="status">Request sent. We’ll follow up by email.</p>

  return (
    <form id="emmett-help-form" className={styles.form} onSubmit={sendRequest}>
      <label>Your Name
        <input name="name" autoComplete="name" maxLength={100} required/>
      </label>
      <label>Email Address
        <input name="email" type="email" autoComplete="email" maxLength={254} required/>
      </label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button disabled={pending}>{pending ? 'Sending…' : 'Send Help Request'}</button>
    </form>
  )
}

export default function EmmettStoreGate() {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const [helpOpen, setHelpOpen] = useState(false)

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setError('')
    setPending(true)
    try {
      const response = await fetch('/api/storefront/emmett', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({lastName: fields.get('lastName'), badge: fields.get('badge')}),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error || 'Unable to sign in.')
        return
      }
      window.location.reload()
    } catch {
      setError('Unable to sign in. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className={styles.screen}>
      <section className={styles.panel} aria-labelledby="emmett-heading">
        <img className={styles.patch} src="/brand/emmett/patch.webp" alt="" width={104} height={112}/>
        <p className={styles.department}>Emmett Township Department of Public Safety</p>
        <h1 id="emmett-heading">Personnel Store</h1>
        <p className={styles.intro}>Sign in with your last name and badge number.</p>
        <form className={styles.form} onSubmit={signIn}>
          <label>Last Name
            <input name="lastName" autoComplete="family-name" maxLength={80} required/>
          </label>
          <label>Badge Number
            <input name="badge" type="password" inputMode="numeric" autoComplete="off"
              pattern="[0-9]{3,8}" maxLength={8} required/>
          </label>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button disabled={pending}>{pending ? 'Signing in…' : 'Enter Store'}</button>
        </form>
        <button type="button" className={styles.helpButton} aria-expanded={helpOpen}
          aria-controls="emmett-help" onClick={() => setHelpOpen(open => !open)}>
          {helpOpen ? 'Close Help' : 'Help'}
        </button>
        <div id="emmett-help" hidden={!helpOpen}>
          {helpOpen && <StoreHelp/>}
        </div>
      </section>
    </main>
  )
}
