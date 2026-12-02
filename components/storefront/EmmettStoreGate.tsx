'use client'

import {useState, type FormEvent} from 'react'
import styles from './EmmettStoreGate.module.css'

export default function EmmettStoreGate() {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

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
        <img className={styles.patch} src="/brand/emmett/patch.webp" alt="" width={104} height={104}/>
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
      </section>
    </main>
  )
}
