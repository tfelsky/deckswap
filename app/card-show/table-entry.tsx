'use client'

import { useEffect, useState } from 'react'
import { api, message } from './common'

export default function TableEntry() {
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <form onSubmit={async event => {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('table')).trim().toLowerCase()
    if (!/^[a-f0-9]{8}$/.test(code)) {
      setError('Enter the 8 characters on the sign, using A–F and 0–9.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const table = await api<{code: string}>('join', {code})
      window.location.assign('/card-show/' + table.code)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }}>
    <label htmlFor="table-code">Table code</label>
    <div>
      <input id="table-code" name="table" disabled={!ready} autoComplete="off" spellCheck={false} required placeholder="8 characters" aria-describedby="table-help" onChange={() => setError('')}/>
      <button disabled={!ready || busy}>{busy ? 'Checking…' : 'Enter table →'}</button>
    </div>
    {error && <div role="alert">{error}</div>}
    <small id="table-help">Use the code on the table sign or scan its QR code with your camera.</small>
  </form>
}
