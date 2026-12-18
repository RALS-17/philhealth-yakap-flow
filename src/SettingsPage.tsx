import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from './AdminIcons'
import {
  countBenefitsCompletions,
  deleteAllBenefitsCompletions,
  fetchAllBenefitsCompletions,
} from './lib/benefitsStore'
import { exportCompletedToExcel } from './lib/benefitsExport'

type Props = {
  siteCode: string
  siteName: string
  adminEmail?: string
  /** Called after records were deleted, so the lists reload. */
  onDataChanged?: () => void
}

type Stats = { count: number | null; oldest: string | null; newest: string | null; error: string | null }

const fmtDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' }) : '—'

export default function SettingsPage({ siteCode, siteName, adminEmail, onDataChanged }: Props) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [busy, setBusy] = useState<'download' | 'delete' | null>(null)
  const [progress, setProgress] = useState(0)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [downloadedAt, setDownloadedAt] = useState<number | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [sure, setSure] = useState(false)
  const [typed, setTyped] = useState('')
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const loadStats = useCallback(async () => {
    const s = await countBenefitsCompletions(siteCode)
    if (alive.current) setStats(s)
  }, [siteCode])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const download = async () => {
    if (busy) return
    setBusy('download')
    setNotice(null)
    setProgress(0)
    const res = await fetchAllBenefitsCompletions(siteCode, (n) => alive.current && setProgress(n))
    if (!alive.current) return
    if (res.error) {
      setBusy(null)
      setNotice({
        kind: 'err',
        text: `Download stopped: ${res.error} Nothing was deleted. Please try again.`,
      })
      return
    }
    if (!res.data.length) {
      setBusy(null)
      setNotice({ kind: 'err', text: 'There are no completed records to download.' })
      return
    }
    const name = exportCompletedToExcel(res.data, {
      siteName,
      adminEmail,
      scope: 'All completed records',
    })
    setBusy(null)
    setDownloadedAt(Date.now())
    setNotice({ kind: 'ok', text: `Downloaded ${res.data.length.toLocaleString()} records as ${name}. Check your Downloads folder.` })
  }

  const closeConfirm = () => {
    if (busy === 'delete') return
    setConfirmOpen(false)
    setSure(false)
    setTyped('')
  }

  const doDelete = async () => {
    if (busy || !sure || typed.trim().toUpperCase() !== 'DELETE') return
    setBusy('delete')
    const res = await deleteAllBenefitsCompletions()
    if (!alive.current) return
    setBusy(null)
    if (!res.ok) {
      setNotice({ kind: 'err', text: res.error || 'Could not delete the records.' })
      closeConfirm()
      return
    }
    setConfirmOpen(false)
    setSure(false)
    setTyped('')
    setDownloadedAt(null)
    setNotice({ kind: 'ok', text: `${res.deleted.toLocaleString()} completed records were deleted from the database.` })
    await loadStats()
    onDataChanged?.()
  }

  const count = stats?.count ?? null
  const empty = count === 0

  return (
    <>
      <div className="dash-toolbar">
        <div className="dash-toolbar-inner">
          <div className="dash-toolbar-title">
            <h1>Settings</h1>
            <p className="dash-period-text">Data management for {siteName}</p>
          </div>
        </div>
      </div>

      <main className="dash-main">
        <div className="dash-content st-wrap">
          {notice && (
            <div className={notice.kind === 'ok' ? 'st-notice st-notice-ok' : 'st-notice st-notice-err'} role="status">
              {notice.text}
            </div>
          )}

          <section className="dash-card st-card" aria-label="Completed records">
            <div className="st-stats">
              <div>
                <small>Completed records stored</small>
                <strong>{count === null ? (stats?.error ? '—' : '…') : count.toLocaleString()}</strong>
              </div>
              <div>
                <small>Oldest</small>
                <strong>{fmtDay(stats?.oldest ?? null)}</strong>
              </div>
              <div>
                <small>Newest</small>
                <strong>{fmtDay(stats?.newest ?? null)}</strong>
              </div>
            </div>
            {stats?.error && <p className="st-err">Could not read the count: {stats.error}</p>}
            <p className="st-note">
              These settings apply to the <b>Done list only</b>. Ongoing and paused patients are never affected.
            </p>
          </section>

          <section className="dash-card st-card" aria-label="Download completed records">
            <h2>
              <Icon name="download" size={16} />
              1. Download completed records
            </h2>
            <p className="dash-card-sub">
              Saves every completed record of {siteName} as an Excel file (.xlsx), with a summary sheet.
              Do this first, then keep the file somewhere safe.
            </p>
            <div className="st-actions">
              <button type="button" className="dash-btn-primary" disabled={!!busy || empty} onClick={() => void download()}>
                <Icon name="download" size={15} />
                <span>
                  {busy === 'download'
                    ? progress
                      ? `Preparing… ${progress.toLocaleString()} records`
                      : 'Preparing…'
                    : 'Download Excel file'}
                </span>
              </button>
              {downloadedAt && <span className="st-done">✓ Downloaded this session</span>}
            </div>
          </section>

          <section className="dash-card st-card st-danger" aria-label="Delete completed records">
            <h2>
              <Icon name="trash" size={16} />
              2. Delete all completed records
            </h2>
            <p className="dash-card-sub">
              Permanently removes <b>all {count === null ? '' : count.toLocaleString() + ' '}completed records</b> of {siteName} from the
              database to free up storage. This cannot be undone.
            </p>
            <ul className="st-points">
              <li>Download the Excel file first and check that it opens.</li>
              <li>Ongoing / paused patients are kept.</li>
              <li>The Activity log keeps one line saying the records were cleared. Insights history is kept.</li>
            </ul>
            <div className="st-actions">
              <button
                type="button"
                className="st-btn-danger"
                disabled={!!busy || empty || count === null}
                onClick={() => setConfirmOpen(true)}
              >
                <Icon name="trash" size={15} />
                <span>Delete all completed records…</span>
              </button>
            </div>
          </section>
        </div>
      </main>

      {confirmOpen && (
        <div className="ben-modal-overlay" role="presentation" onClick={closeConfirm}>
          <div
            className="ben-modal st-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="st-del-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="st-del-title">Delete all completed records?</h3>
            <p className="ben-modal-message">
              This will permanently delete <b>{count?.toLocaleString() ?? 'all'}</b> completed records of {siteName}.
              It cannot be undone.
            </p>
            {!downloadedAt && (
              <p className="st-warn">You have not downloaded the Excel file in this session. Download it first.</p>
            )}
            <label className="st-check">
              <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} disabled={busy === 'delete'} />
              <span>I downloaded the Excel file and saved it.</span>
            </label>
            <label className="st-type">
              <span>
                Type <b>DELETE</b> to confirm
              </span>
              <input
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={busy === 'delete'}
              />
            </label>
            <div className="ben-modal-actions">
              <button type="button" className="btn btn-outline" onClick={closeConfirm} disabled={busy === 'delete'}>
                <span>Cancel</span>
              </button>
              <button
                type="button"
                className="st-btn-danger st-btn-solid"
                disabled={busy === 'delete' || !sure || typed.trim().toUpperCase() !== 'DELETE'}
                onClick={() => void doDelete()}
              >
                <span>{busy === 'delete' ? 'Deleting…' : 'Delete permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
