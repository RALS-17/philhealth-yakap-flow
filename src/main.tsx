import { StrictMode, useEffect, useRef, useState, FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import BenefitsApp from './BenefitsApp'
import BenefitsDashboard from './BenefitsDashboard'
import { AppSkeleton } from './Skeletons'
import { clearAllViewState, readRole, rememberRole } from './lib/viewState'
import {
  loginBenefits,
  logoutBenefits,
  restoreBenefitsSession,
  onBenefitsSignedOut,
  checkBenefitsSession,
  type BenefitsUser,
} from './lib/benefitsAuth'
import { ACTIVE_BRANCH, BRANCHES, BRANCH_NAME, COMING_SOON_BRANCHES, branchPath } from './lib/branchConfig'
import './index.css'

/**
 * Benefits Programs only. Sign-in is verified by Supabase Auth; the role and branch come
 * from the server (benefits_profiles), never from the URL or browser storage.
 * (The old flow-guide App / Dashboard / lib/auth.ts are no longer loaded.)
 */

function LoginScreen({ onLogin, notice }: { onLogin: (u: BenefitsUser) => void; notice?: string | null }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(notice ?? null)
  const [showPass, setShowPass] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    const res = await loginBenefits(email, password)
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    onLogin(res.user)
  }

  const hero = ACTIVE_BRANCH?.heroImage
  return (
    <div className="lg-split">
      <section className="lg-form-side">
        {hero && (
          <div className="lg-banner" aria-hidden="true">
            <img src={`${import.meta.env.BASE_URL}${hero}`} alt="" onError={(e) => (e.currentTarget.parentElement!.style.display = 'none')} />
          </div>
        )}
        <form className="lg-form" onSubmit={(e) => void submit(e)}>
          <div className="lg-brand">
            <img
              src={`${import.meta.env.BASE_URL}global-care-logo.svg`}
              alt=""
              width={40}
              height={40}
              onError={(e) => (e.currentTarget.style.display = 'none')}
            />
            <span>GCare Benefits</span>
          </div>
          <h1 className="lg-title">Welcome back</h1>
          <p className="lg-sub">Sign in to manage PhilHealth Benefits Programs.</p>

          <div className="lg-field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(null)
              }}
              placeholder="you@branch.com"
              autoFocus
              required
            />
          </div>

          <div className="lg-field">
            <label htmlFor="auth-pass">Password</label>
            <div className="lg-pass">
              <input
                id="auth-pass"
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setError(null)
                }}
                placeholder="Enter your password"
                required
              />
              <button type="button" onClick={() => setShowPass((v) => !v)} tabIndex={-1}>
                {showPass ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {error && <div className="lg-error" role="alert">{error}</div>}

          <button type="submit" className="lg-submit" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>

          <p className="lg-note">Accounts are created by your branch admin.</p>
        </form>
      </section>

      <aside className="lg-hero" aria-hidden="true">
        {hero && (
          <img src={`${import.meta.env.BASE_URL}${hero}`} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
        )}
        <div className="lg-hero-text">
          <strong>GCare PhilHealth Benefits Programs</strong>
          <span>{BRANCH_NAME} · Guide patients through every benefits program, step by step.</span>
        </div>
      </aside>
    </div>
  )
}

/**
 * Data privacy notice on the home page. The wording is kept here so the hospital's
 * Data Privacy Officer can review and change it in one place.
 */
const PRIVACY_NOTICE = {
  title: 'Your patients’ data stays in your branch',
  lead:
    'Each Global Care branch works in its own separate workspace with its own database. Patient information entered by a branch is stored in that branch’s database and is available only to that branch’s authorized staff and administrators.',
  points: [
    { h: 'Separate by branch', p: 'One branch cannot open another branch’s records.' },
    { h: 'Authorized access only', p: 'Everyone signs in with a personal account created by their branch administrator.' },
    { h: 'Activity is recorded', p: 'The system keeps a log of who completed, renamed or deleted an entry.' },
  ],
  note: 'For questions about how personal data is handled, please contact your branch’s Data Privacy Officer.',
}

/** Hospital photos, fading from one to the next (inside the hero frame). */
function HeroSlides() {
  const base = import.meta.env.BASE_URL
  const [failed, setFailed] = useState<string[]>([])
  const slides = [...BRANCHES, ...COMING_SOON_BRANCHES].filter((b) => b.heroImage && !failed.includes(b.code))
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const idx = slides.length ? i % slides.length : 0

  useEffect(() => {
    if (paused || slides.length < 2) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(() => setI((n) => n + 1), 5500)
    return () => window.clearInterval(t)
  }, [paused, slides.length])

  if (!slides.length) return <div className="lp-slides lp-slides-empty" aria-hidden="true" />
  const cur = slides[idx]
  const { org, place } = splitName(cur.name)
  return (
    <div className="lp-slides" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {slides.map((b, n) => (
        <img
          key={b.code}
          className={`lp-slide${n === idx ? ' on' : ''}`}
          src={`${base}${b.heroImage}`}
          alt={n === idx ? b.name : ''}
          aria-hidden={n === idx ? undefined : true}
          onError={() => setFailed((f) => [...f, b.code])}
        />
      ))}
      <div className="lp-slide-ui">
        <div className="lp-slide-name" key={cur.code}>
          <small>{org}</small>
          <strong>{place}</strong>
        </div>
        {slides.length > 1 && (
          <div className="lp-dots" role="tablist" aria-label="Hospital photos">
            {slides.map((b, n) => (
              <button
                key={b.code}
                type="button"
                role="tab"
                aria-selected={n === idx}
                aria-label={b.name}
                className={n === idx ? 'on' : ''}
                onClick={() => setI(n)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** "Global Care Canlubang" -> { org: "Global Care", place: "Canlubang" } */
function splitName(name: string) {
  const m = name.match(/^(Global Care)\s+(.+)$/i)
  return m ? { org: m[1], place: m[2] } : { org: 'Global Care', place: name }
}

/** Shown at the bare address (or an unknown one): choose which branch to open. */
function BranchPicker() {
  const base = import.meta.env.BASE_URL
  const hideOnError = (e: { currentTarget: HTMLImageElement }) => (e.currentTarget.style.display = 'none')
  const year = new Date().getFullYear()
  const liveCount = BRANCHES.length
  const soonCount = COMING_SOON_BRANCHES.length

  const rootRef = useRef<HTMLDivElement>(null)

  // Scroll animations: reveal parts as they enter, a progress bar, a nav shadow and a light parallax.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const els = Array.from(root.querySelectorAll<HTMLElement>('.lp-reveal'))
    const show = (el: Element) => el.classList.add('in')
    let io: IntersectionObserver | null = null
    if (!('IntersectionObserver' in window) || reduce) {
      els.forEach(show)
    } else {
      io = new IntersectionObserver(
        (entries) =>
          entries.forEach((en) => {
            if (en.isIntersecting) {
              show(en.target)
              io?.unobserve(en.target)
            }
          }),
        { threshold: 0.14, rootMargin: '0px 0px -6% 0px' },
      )
      els.forEach((el) => io!.observe(el))
    }

    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const y = window.scrollY
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
        root.style.setProperty('--sp', String(Math.min(1, y / max)))
        if (!reduce) root.style.setProperty('--sy', String(Math.min(y, 900)))
        root.classList.toggle('lp-scrolled', y > 8)
      })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      io?.disconnect()
      window.removeEventListener('scroll', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div className="lp" ref={rootRef}>
      <div className="lp-progress" aria-hidden="true" />
      <header className="lp-nav">
        <a className="lp-nav-brand" href="#top">
          <img src={`${base}global-care-logo.svg`} alt="" width={34} height={34} onError={hideOnError} />
          <span>GCare <b>Benefits</b></span>
        </a>
        <nav className="lp-nav-links" aria-label="Sections">
          <a href="#branches">Branches</a>
          <a href="#about">Features</a>
          <a href="#privacy">Privacy</a>
        </nav>
      </header>

      <section className="lp-hero" id="top">
        <svg className="lp-ecg" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
          <path
            pathLength="1"
            d="M0 70 H300 L322 70 L338 28 L358 108 L376 46 L388 70 H640 L660 70 L676 36 L694 100 L710 52 L720 70 H1200"
            fill="none"
          />
        </svg>
        <div className="lp-hero-grid">
          <div className="lp-hero-copy">
            <span className="lp-pill">
              <i className="lp-live" aria-hidden="true" />
              {soonCount > 0 ? `Live in ${liveCount} branches · ${soonCount} more coming` : `Live in all ${liveCount} branches`}
            </span>
            <h1>
              Every PhilHealth benefit,
              <span className="lp-grad"> guided step by step.</span>
            </h1>
            <p>
              Help each patient reach the right benefit with confidence, and give your administrators a
              clear picture of how every branch is doing.
            </p>
            <div className="lp-hero-actions">
              <a className="lp-btn lp-btn-primary" href="#branches">
                Choose your branch
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </a>
              <a className="lp-btn lp-btn-ghost" href="#about">See what's inside</a>
            </div>
            <ul className="lp-trust">
              <li>Pause &amp; resume any patient</li>
              <li>Live dashboard</li>
              <li>Full activity log</li>
            </ul>
          </div>

          <div className="lp-hero-visual">
            <div className="lp-frame">
              <HeroSlides />
            </div>
            <div className="lp-float lp-float-a" aria-hidden="true">
              <span className="lp-float-ico">✓</span>
              <div><strong>Guided steps</strong><small>From start to finish</small></div>
            </div>
            <div className="lp-float lp-float-b" aria-hidden="true">
              <span className="lp-float-ico lp-float-ico-teal">♥</span>
              <div><strong>Right Benefit</strong><small>Right Patient · Right Time</small></div>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-section lp3-branches" id="branches">
        <div className="lp-section-head lp-reveal">
          <span className="lp-kicker">Branches</span>
          <h2>Select your branch</h2>
          <p>Each branch has its own secure workspace and sign-in.</p>
        </div>
        <div className="lp-grid">
          {BRANCHES.map((b, n) => {
            const { org, place } = splitName(b.name)
            return (
              <a
                key={b.code}
                className="lp-card lp-reveal lp-zoom"
                href={branchPath(b)}
                aria-label={`Open ${b.name} workspace`}
                style={{ transitionDelay: `${n * 80}ms` }}
              >
                <div className="lp-card-media">
                  <span className="lp-card-initial" aria-hidden="true">GC</span>
                  {b.heroImage && <img src={`${base}${b.heroImage}`} alt="" loading="lazy" onError={hideOnError} />}
                  <span className="lp3-plate" aria-hidden="true">{b.code.toUpperCase()}</span>
                  <span className="lp3-open"><i aria-hidden="true" />Open</span>
                </div>
                <div className="lp-card-body">
                  <div className="lp-card-title">
                    <span className="lp-card-org">{org}</span>
                    <strong className="lp-card-place">{place}</strong>
                  </div>
                  <svg className="lp3-pulse" viewBox="0 0 160 22" preserveAspectRatio="none" aria-hidden="true">
                    <path pathLength="1" d="M0 11 H52 L58 11 L64 3 L71 19 L77 7 L81 11 H160" fill="none" />
                  </svg>
                  <span className="lp-card-go">
                    Open workspace
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                </div>
              </a>
            )
          })}
          {COMING_SOON_BRANCHES.map((b, n) => {
            const { org, place } = splitName(b.name)
            return (
              <div
                key={b.code}
                className="lp-card lp-card-soon lp-reveal lp-zoom"
                aria-disabled="true"
                style={{ transitionDelay: `${(n + BRANCHES.length) * 80}ms` }}
              >
                <div className="lp-card-media" aria-hidden="true">
                  <span className="lp-card-initial">GC</span>
                  {b.heroImage && <img src={`${base}${b.heroImage}`} alt="" loading="lazy" onError={hideOnError} />}
                  <span className="lp3-plate">{b.code.toUpperCase()}</span>
                </div>
                <div className="lp-card-body">
                  <div className="lp-card-title">
                    <span className="lp-card-org">{org}</span>
                    <strong className="lp-card-place">{place}</strong>
                  </div>
                  <span className="lp-soon-badge">Coming soon</span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="lp-section lp2-inside" id="about">
        <div className="lp2-head lp-reveal">
          <span className="lp2-sign"><i aria-hidden="true">↳</i>Inside the workspace</span>
          <h2>Built for the front desk and the office</h2>
          <p>Everything staff and administrators need, in one calm workspace.</p>
        </div>

        <article className="lp2-feat">
          <div className="lp2-feat-text lp-reveal lp-from-left">
            <span className="lp2-role"><b>01</b>For administrators</span>
            <h3>The whole branch at a glance</h3>
            <p>A live dashboard that compares the day with the previous period, filtered by any date range.</p>
            <ul className="lp2-list">
              <li>Daily census, side by side with the last period</li>
              <li>Turnaround time for every program</li>
              <li>Why patients pause or cancel</li>
            </ul>
          </div>
          <div className="lp2-monitor lp-reveal lp-from-right" role="img" aria-label="Sample dashboard showing patient count, average turnaround and cancellations">
            <div className="lp2-mon-top">
              <span><i className="lp2-rec" aria-hidden="true" />LIVE</span>
              <span>CENSUS · THIS PERIOD VS PREVIOUS</span>
            </div>
            <div className="lp2-vitals">
              <div className="lp2-vital v-green"><small>Patients</small><b>128</b><em>▲ 12%</em></div>
              <div className="lp2-vital v-cyan"><small>Avg turnaround</small><b>3.4<u>d</u></b><em>▼ 0.6 d</em></div>
              <div className="lp2-vital v-amber"><small>Cancelled</small><b>4</b><em>2 reasons</em></div>
            </div>
            <div className="lp2-scope">
              <svg viewBox="0 0 600 110" preserveAspectRatio="none" aria-hidden="true">
                <path className="lp2-prev" d="M0 78 C40 70 70 58 110 64 S170 84 210 68 S280 46 320 58 S390 80 430 66 S500 50 540 60 S580 72 600 66" fill="none" />
                <path className="lp2-trace" pathLength="1" d="M0 70 H120 L134 70 L146 30 L160 98 L172 48 L180 70 H300 L314 70 L326 22 L342 98 L354 44 L362 70 H480 L494 70 L506 34 L520 92 L530 52 L538 70 H600" fill="none" />
              </svg>
              <span className="lp2-sweep" aria-hidden="true" />
            </div>
            <span className="lp2-sample">Sample view</span>
          </div>
        </article>

        <article className="lp2-feat lp2-feat-flip">
          <div className="lp2-feat-text lp-reveal lp-from-right">
            <span className="lp2-role"><b>02</b>For staff</span>
            <h3>Guided, one step at a time</h3>
            <p>Each program is walked through to the end, so nothing is skipped. Not finished? Pause the patient and pick up later.</p>
            <ul className="lp2-list">
              <li>A clear next step on every screen</li>
              <li>Pause and resume any patient</li>
              <li>Works on the front-desk screen or a phone</li>
            </ul>
          </div>
          <div className="lp2-path lp-reveal lp-from-left" role="img" aria-label="Sample progress through five steps, currently on step four">
            <div className="lp2-track" aria-hidden="true"><span /></div>
            <ol className="lp2-stations">
              <li className="done"><i>✓</i><span>Step 1</span></li>
              <li className="done"><i>✓</i><span>Step 2</span></li>
              <li className="done"><i>✓</i><span>Step 3</span></li>
              <li className="now"><i>4</i><span>Step 4</span><em className="lp2-here">You are here</em></li>
              <li><i>5</i><span>Step 5</span></li>
            </ol>
            <div className="lp2-paused">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" /></svg>
              <span>Paused patients wait in your list, ready to resume.</span>
            </div>
          </div>
        </article>

        <article className="lp2-feat">
          <div className="lp2-feat-text lp-reveal lp-from-left">
            <span className="lp2-role"><b>03</b>Accountability</span>
            <h3>Know who did what</h3>
            <p>Every completion, rename, pause and cancellation is recorded with the person and the time, so any record can be traced.</p>
            <ul className="lp2-list">
              <li>Recorded by the system from each sign-in</li>
              <li>Visible to your branch administrators only</li>
            </ul>
          </div>
          <div className="lp2-chart lp-reveal lp-from-right" role="img" aria-label="Sample activity log with time, entry and person">
            <div className="lp2-chart-head" aria-hidden="true"><span>Time</span><span>Entry</span><span>By</span></div>
            <ul>
              <li><time>08:42</time><span className="lp2-act a-done">Completed</span><i className="lp2-redact" /><span className="lp2-who">Front desk</span></li>
              <li><time>09:10</time><span className="lp2-act a-edit">Renamed</span><i className="lp2-redact lp2-redact-s" /><span className="lp2-who">Front desk</span></li>
              <li><time>09:35</time><span className="lp2-act a-stop">Cancelled</span><i className="lp2-redact" /><span className="lp2-who">Admin</span></li>
            </ul>
            <span className="lp2-sample">Sample view · names hidden</span>
          </div>
        </article>
      </section>

      <section className="lp-section lp2-privacy" id="privacy">
        <div className="lp2-priv lp-reveal">
          <div className="lp2-priv-text">
            <span className="lp2-sign"><i aria-hidden="true">↳</i>Data privacy</span>
            <h2>{PRIVACY_NOTICE.title}</h2>
            <p className="lp2-priv-lead">{PRIVACY_NOTICE.lead}</p>
            <ol className="lp2-priv-points">
              {PRIVACY_NOTICE.points.map((x) => (
                <li key={x.h}>
                  <strong>{x.h}</strong>
                  <span>{x.p}</span>
                </li>
              ))}
            </ol>
            <p className="lp2-priv-note">{PRIVACY_NOTICE.note}</p>
          </div>
          <div className="lp2-vault" aria-hidden="true">
            <div className="lp2-vault-cap">{BRANCHES.length} branches · {BRANCHES.length} separate workspaces</div>
            <div className="lp2-rooms">
              {BRANCHES.map((b) => (
                <div className="lp2-room" key={b.code}>
                  <svg viewBox="0 0 24 24" width="20" height="20"><rect x="5" y="10.5" width="14" height="9.5" rx="2.2" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                  <b>{b.code.toUpperCase()}</b>
                  <small>Own database</small>
                </div>
              ))}
            </div>
            <div className="lp2-vault-foot">No records cross between branches</div>
          </div>
        </div>
      </section>

      <section className="lp2-ticket-wrap lp-reveal">
        <div className="lp2-ticket">
          <div className="lp2-ticket-main">
            <h2>Ready to check in?</h2>
            <p>Pick your branch and sign in with your account.</p>
            <a className="lp-btn lp-btn-primary" href="#branches">Choose your branch</a>
          </div>
          <div className="lp2-ticket-stub" aria-hidden="true">
            <small>Now serving</small>
            <b>001</b>
            <span>GCare Benefits</span>
          </div>
        </div>
      </section>

      <footer className="lp-footer lp-reveal">
        <span>© {year} Global Care · GCare PhilHealth Benefits Programs</span>
        <span>
          <a className="lp-foot-link" href="#privacy">Data privacy</a> · We Care. We Guide. We Serve.
        </span>
      </footer>
    </div>
  )
}

function hashFor(user: BenefitsUser): string {
  return user.role === 'admin' ? 'benefits-monitor' : 'benefits'
}

const KICKED = 'Your login ended because the password was changed or the account was updated. Please sign in again.'

function Root() {
  const [session, setSession] = useState<BenefitsUser | null>(null)
  const [booting, setBooting] = useState(true)
  const [kickedMsg, setKickedMsg] = useState<string | null>(null)

  // Restore a valid login after refresh, and react when the login expires / is revoked.
  useEffect(() => {
    let alive = true
    void restoreBenefitsSession().then(async (u) => {
      if (!alive) return
      // Make sure the server still accepts this login (a password reset ends it).
      if (u && (await checkBenefitsSession()) === 'revoked') {
        if (!alive) return
        setKickedMsg(KICKED)
        u = null
      }
      if (!alive) return
      setSession(u)
      setBooting(false)
    })
    const off = onBenefitsSignedOut(() => {
      if (alive) setSession(null)
    })
    return () => {
      alive = false
      off()
    }
  }, [])

  // While signed in, re-check with the server every minute and whenever the tab is opened again,
  // so a password reset signs everyone out (admins included) within about a minute.
  useEffect(() => {
    if (!session) return
    let busy = false
    const verify = async () => {
      if (busy) return
      busy = true
      const r = await checkBenefitsSession()
      busy = false
      if (r === 'revoked') {
        setKickedMsg(KICKED)
        setSession(null)
      }
    }
    const timer = window.setInterval(verify, 60_000)
    const onVisible = () => { if (document.visibilityState === 'visible') void verify() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [session])

  // The URL hash is cosmetic only — what you can see is decided by your server-side role.
  useEffect(() => {
    if (!session) return
    const want = hashFor(session)
    const fix = () => {
      // "#benefits-monitor/insights" is fine: the part after the slash is the page the user is on.
      const h = window.location.hash.replace(/^#\/?/, '')
      if (h !== want && !h.startsWith(`${want}/`)) {
        window.location.hash = `#${want}`
      }
    }
    fix()
    window.addEventListener('hashchange', fix)
    return () => window.removeEventListener('hashchange', fix)
  }, [session])

  // Remember which kind of screen to show as a skeleton next time; forget everything when signed out.
  useEffect(() => {
    if (booting) return
    if (session) rememberRole(session.role === 'admin' ? 'admin' : 'staff')
    else clearAllViewState()
  }, [session, booting])

  const handleLogout = () => {
    clearAllViewState()
    void logoutBenefits().then(() => {
      setSession(null)
      window.location.hash = '#/'
    })
  }

  if (booting) {
    return <AppSkeleton kind={readRole()} />
  }

  if (!session) {
    return <LoginScreen onLogin={(u) => { setKickedMsg(null); setSession(u) }} notice={kickedMsg} />
  }

  if (session.role === 'admin') {
    return (
      <BenefitsDashboard
        onLogout={handleLogout}
        adminEmail={session.email}
        siteCode={session.siteCode}
        siteName={session.siteName}
      />
    )
  }
  return (
    <BenefitsApp
      onLogout={handleLogout}
      staffEmail={session.email}
      siteCode={session.siteCode}
      siteName={session.siteName}
    />
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {ACTIVE_BRANCH ? <Root /> : <BranchPicker />}
  </StrictMode>,
)
