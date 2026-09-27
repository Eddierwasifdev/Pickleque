import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { EditLineupModal } from './components/court/EditLineupModal'
import { LiveCourtCard } from './components/court/LiveCourtCard'
import { CenterMorphModal } from './components/motion/CenterMorphModal'
import { PlayerQueueMenu } from './components/queue/PlayerQueueMenu'
import { SessionLeaderboard } from './components/session/SessionLeaderboard'
import { SessionPlayerProfile } from './components/session/SessionPlayerProfile'
import { SessionWrapped } from './components/session/SessionWrapped'
import singleIcon from './assets/single.png'
import doubleIcon from './assets/double.png'
import './App.css'

type Tier = 'Novice' | 'Beginner' | 'Intermediate' | 'Advanced' | 'Final Boss'
type SetupPlayer = { id: string; name: string; tier: Tier; isMe: boolean }
type AppRoute = { page: 'home' | 'create' } | { page: 'session'; id: string }

const tiers: Tier[] = ['Novice', 'Beginner', 'Intermediate', 'Advanced', 'Final Boss']
const tierRatings: Record<Tier, string> = { Novice: '2.0', Beginner: '2.5+', Intermediate: '3.0+', Advanced: '4.0+', 'Final Boss': '4.5+' }
const playerColors = ['mint', 'orange', 'aqua', 'pink', 'gold', 'violet']

function getGuestKey() {
  const existing = localStorage.getItem('rallyq_guest_key')
  if (existing) return existing
  const key = crypto.randomUUID()
  localStorage.setItem('rallyq_guest_key', key)
  return key
}

function getRoute(): AppRoute {
  const sessionMatch = window.location.pathname.match(/^\/session\/([^/]+)$/)
  if (sessionMatch) return { page: 'session', id: sessionMatch[1] }
  if (window.location.pathname === '/create') return { page: 'create' }
  return { page: 'home' }
}

function useRoute() {
  const [route, setRoute] = useState<AppRoute>(getRoute)
  useEffect(() => {
    const onPopState = () => setRoute(getRoute())
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])
  const navigate = (path: string) => {
    history.pushState({}, '', path)
    setRoute(getRoute())
    const hash = path.includes('#') ? path.slice(path.indexOf('#') + 1) : ''
    if (hash) {
      window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' }), 0)
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
  return { route, navigate }
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    trophy: <><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4" /></>,
    chart: <><path d="M4 19V9M10 19V5M16 19v-7M22 19H2" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    back: <><path d="m15 18-6-6 6-6" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    trash: <><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /></>,
    spark: <><path d="m12 3 1.4 4.1L17 9l-3.6 1.9L12 15l-1.4-4.1L7 9l3.6-1.9L12 3Z" /><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z" /></>,
    close: <><path d="M6 6l12 12M18 6 6 18" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function Brand({ onClick }: { onClick: () => void }) {
  return (
    <button className="brand" onClick={onClick} aria-label="openqueue home">
      <span className="brand-mark"><span /></span>
      <span>open<span>queue</span></span>
    </button>
  )
}

function Header({ navigate, onProfile, compact = false }: { navigate: (path: string) => void; onProfile: () => void; compact?: boolean }) {
  return (
    <header className={`site-header ${compact ? 'compact' : ''}`}>
      <Brand onClick={() => navigate('/')} />
      {!compact && <nav><a href="#session-history">History</a><a href="#how-it-works">How it works</a><a href="#features">Features</a></nav>}
      <div className="header-actions">
        <button className="icon-button profile-button" onClick={onProfile} aria-label="Open my profile"><Icon name="user" size={18} /><span>My stats</span></button>
        {!compact && <button className="button button-dark button-small" onClick={() => navigate('/create')}><Icon name="plus" size={17} /> Host a session</button>}
      </div>
    </header>
  )
}

function ProfilePanel({ guestKey, onClose }: { guestKey: string; onClose: () => void }) {
  const profile = useQuery(api.queue.getGuestProfile, { guestKey })
  const recordedGames = (profile?.wins ?? 0) + (profile?.losses ?? 0)
  const winRate = recordedGames ? Math.round(((profile?.wins ?? 0) / recordedGames) * 100) : 0
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <aside className="profile-panel" onMouseDown={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={onClose}><Icon name="close" /></button>
        <div className="profile-avatar">{profile?.name?.slice(0, 1).toUpperCase() || 'G'}<span /></div>
        <p className="eyebrow">Guest profile</p>
        <h2>{profile?.name || 'New player'}</h2>
        <p className="muted">Your match history stays saved on this device—no account needed.</p>
        <div className="profile-record">
          <div><strong>{profile?.wins ?? 0}</strong><span>Wins</span></div>
          <div><strong>{profile?.losses ?? 0}</strong><span>Losses</span></div>
          <div><strong>{winRate}%</strong><span>Win rate</span></div>
        </div>
        {profile?.recentMatches.length ? <div className="recent-matches"><h3>Recent matches</h3>{profile.recentMatches.map((match) => <div key={match.matchId}><span className={match.won ? 'match-win' : 'match-loss'}>{match.won ? 'W' : 'L'}</span><span><strong>{match.sessionName}</strong><small>{new Date(match.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span><b>{match.score ?? '—'}</b></div>)}</div> : null}
        <div className="profile-note"><Icon name="spark" size={18} /><span><strong>{profile?.sessionsPlayed ?? 0} sessions played</strong><br />Keep rallying to build your record.</span></div>
      </aside>
    </div>
  )
}

function MiniCourt() {
  const people = [
    { initials: 'JR', className: 'mint p1', tier: '5' },
    { initials: 'MC', className: 'orange p2', tier: '2' },
    { initials: 'SW', className: 'aqua p3', tier: '3' },
    { initials: 'AL', className: 'pink p4', tier: '4' },
  ]
  return (
    <div className="live-court-card hero-court">
      <div className="court-card-head">
        <span className="court-number">COURT 1</span>
        <span className="hero-live-pill"><i /> LIVE</span>
      </div>
      <div className="court live-court">
        <div className="court-lines"><span className="net" /><span className="kitchen left" /><span className="kitchen right" /></div>
        <span className="rally-ball hero-rally-ball" aria-hidden="true" />
        {people.map((person) => <div key={person.initials} className={`court-player ${person.className}`}><b>{person.initials}</b><small>{person.tier}</small></div>)}
      </div>
      <div className="court-matchup"><span>Final Boss</span><em>VS</em><span>Everyone</span></div>
    </div>
  )
}

function SessionHistory({ guestKey, navigate }: { guestKey: string; navigate: (path: string) => void }) {
  const sessions = useQuery(api.queue.getSessionHistory, { ownerKey: guestKey })

  return (
    <section className="session-history-section" id="session-history" aria-labelledby="session-history-title">
      <div className="session-history-heading">
        <div>
          <p className="eyebrow">Recent play</p>
          <h2 id="session-history-title">Your sessions</h2>
          <p>Resume an open session or revisit final standings and match history.</p>
        </div>
        {sessions?.length ? <span>{sessions.length} saved</span> : null}
      </div>

      {sessions === undefined ? (
        <div className="session-history-empty" aria-live="polite">Loading your session history…</div>
      ) : sessions.length ? (
        <div className="session-history-grid">
          {sessions.map((session) => (
            <button
              type="button"
              className="session-history-card"
              key={session.sessionId}
              onClick={() => navigate(`/session/${session.sessionId}`)}
              aria-label={`View recap for ${session.name}`}
            >
              <span className="session-history-card-top">
                <span className={`session-history-status ${session.status}`}><i /> {session.status === 'ended' ? 'Ended' : 'Active'}</span>
                <time dateTime={new Date(session.activityAt).toISOString()}>
                  {new Date(session.activityAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                </time>
              </span>
              <strong>{session.name}</strong>
              <span className="session-history-meta">
                <span>{session.format === 'doubles' ? 'Doubles' : 'Singles'}</span>
                <i aria-hidden="true" />
                <span>{session.courtCount} {session.courtCount === 1 ? 'court' : 'courts'}</span>
              </span>
              <span className="session-history-link">{session.status === 'ended' ? 'View recap' : 'Resume session'} <Icon name="arrow" size={17} /></span>
            </button>
          ))}
        </div>
      ) : (
        <div className="session-history-empty">
          <span><Icon name="clock" size={20} /></span>
          <div><strong>No saved sessions yet</strong><p>Sessions you host will appear here automatically.</p></div>
        </div>
      )}
    </section>
  )
}

function LandingPage({ navigate, onProfile, guestKey }: { navigate: (path: string) => void; onProfile: () => void; guestKey: string }) {
  return (
    <div className="landing-page">
      <Header navigate={navigate} onProfile={onProfile} />
      <main>
        <SessionHistory guestKey={guestKey} navigate={navigate} />

        <section className="hero-section">
          <div className="hero-copy">
            <div className="status-badge"><span className="avatar-stack"><i>J</i><i>M</i><i>S</i></span><strong>1,200+ rallies organized</strong></div>
            <h1>Less waiting.<br /><span>More playing.</span></h1>
            <p>Run smooth pickleball sessions with fair rotations, live courts, and match stats—for regulars and guests alike.</p>
            <div className="hero-actions">
              <button className="button button-primary" onClick={() => navigate('/create')}><Icon name="plus" /> Host a session</button>
              <a className="text-link" href="#how-it-works">See how it works <Icon name="arrow" size={17} /></a>
            </div>
            <div className="trust-row"><span><Icon name="check" size={16} /> No sign-up needed</span><span><Icon name="check" size={16} /> Free to host</span></div>
          </div>
          <div className="hero-visual">
            <div className="blob blob-one" /><div className="blob blob-two" />
            <div className="session-preview">
              <div className="preview-heading"><div><span className="overline">THURSDAY, 7:00 PM</span><h3>Sunset Social</h3></div><button>•••</button></div>
              <MiniCourt />
              <div className="queue-preview"><div><span className="queue-icon"><Icon name="users" size={17} /></span><span><strong>Up next</strong><small>4 players in queue</small></span></div><div className="mini-avatars"><i>KP</i><i>NO</i><i>+2</i></div></div>
            </div>
            <div className="float-card float-stats"><span><Icon name="trophy" size={18} /></span><div><strong>3 win streak!</strong><small>New personal best</small></div></div>
            <div className="float-card float-wait"><span><Icon name="clock" size={18} /></span><div><strong>8 min</strong><small>Avg. wait time</small></div></div>
          </div>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="section-intro"><p className="eyebrow">Simple by design</p><h2>From group chat to game on<br />in three easy steps.</h2></div>
          <div className="steps-grid">
            <article><span className="step-number">01</span><div className="step-icon lime"><Icon name="plus" /></div><h3>Create your session</h3><p>Set your courts, format, and game rules. It takes less than a minute.</p></article>
            <article><span className="step-number">02</span><div className="step-icon peach"><Icon name="users" /></div><h3>Add your players</h3><p>Add everyone by name and skill tier. Guests get stats without an account.</p></article>
            <article><span className="step-number">03</span><div className="step-icon blue"><Icon name="trophy" /></div><h3>Play, rotate, repeat</h3><p>openqueue handles fair rotations while you track scores, wins, and losses.</p></article>
          </div>
        </section>

        <section className="feature-band" id="features">
          <div><span className="feature-mark"><Icon name="spark" /></span><p className="eyebrow">Made for open play</p><h2>Everyone gets court time.<br />Every game counts.</h2><p>Keep the energy up with a queue that’s easy to understand and stats players actually want to see.</p></div>
          <div className="feature-list"><span><Icon name="check" /> Fair, automatic rotations</span><span><Icon name="check" /> Singles and doubles</span><span><Icon name="check" /> Guest match profiles</span><span><Icon name="check" /> Live score tracking</span></div>
        </section>
      </main>
      <footer><Brand onClick={() => navigate('/')} /><span>Built for better rallies.</span><span>© 2026 openqueue</span></footer>
    </div>
  )
}

function OptionCard({ selected, onClick, icon, title, text }: { selected: boolean; onClick: () => void; icon: string; title: string; text: string }) {
  return <button type="button" className={`option-card ${selected ? 'selected' : ''}`} onClick={onClick} aria-pressed={selected}><span className="radio-dot">{selected && <Icon name="check" size={12} />}</span><img className="option-icon" src={icon} alt="" /><span><strong>{title}</strong><small>{text}</small></span></button>
}

function CreateSessionPage({ navigate, onProfile, guestKey }: { navigate: (path: string) => void; onProfile: () => void; guestKey: string }) {
  const createSession = useMutation(api.queue.createSession)
  const recentPlayers = useQuery(api.queue.getRecentPlayers, { ownerKey: guestKey })
  const [name, setName] = useState('')
  const [format, setFormat] = useState<'singles' | 'doubles'>('doubles')
  const [courtCount, setCourtCount] = useState(2)
  const [pointsToWin, setPointsToWin] = useState(11)
  const [winBy, setWinBy] = useState(2)
  const [scoreTracking, setScoreTracking] = useState<'winner' | 'score'>('score')
  const [gameLimit, setGameLimit] = useState<number | null>(null)
  const [players, setPlayers] = useState<SetupPlayer[]>([])
  const [newPlayerName, setNewPlayerName] = useState('')
  const [newPlayerTier, setNewPlayerTier] = useState<Tier>('Beginner')
  const [playerError, setPlayerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const updatePlayer = (id: string, patch: Partial<SetupPlayer>) => setPlayers((current) => current.map((player) => ({ ...player, ...(player.id === id ? patch : {}), ...(patch.isMe && player.id !== id ? { isMe: false } : {}) })))
  const availableRecentPlayers = useMemo(() => {
    const addedNames = new Set(players.map((player) => player.name.trim().toLocaleLowerCase()))
    return recentPlayers?.filter((player) => !addedNames.has(player.name.trim().toLocaleLowerCase())) ?? []
  }, [players, recentPlayers])
  const addPlayer = () => {
    const playerName = newPlayerName.trim()
    if (!playerName) {
      setPlayerError('Enter a player name first.')
      return
    }
    if (players.some((player) => player.name.trim().toLocaleLowerCase() === playerName.toLocaleLowerCase())) {
      setPlayerError(`${playerName} is already in this session.`)
      return
    }
    setPlayers((current) => [...current, { id: crypto.randomUUID(), name: playerName, tier: newPlayerTier, isMe: false }])
    setNewPlayerName('')
    setPlayerError('')
  }
  const addRecentPlayers = () => {
    if (!availableRecentPlayers.length) return
    const alreadyHasHost = players.some((player) => player.isMe)
    let addedHost = alreadyHasHost
    setPlayers((current) => [
      ...current,
      ...availableRecentPlayers.map((player) => {
        const isMe = player.isMe && !addedHost
        addedHost ||= isMe
        return { ...player, id: crypto.randomUUID(), isMe }
      }),
    ])
    setPlayerError('')
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const sessionId = await createSession({ name, format, courtCount, pointsToWin, winBy, scoreTracking, gameLimit, ownerKey: guestKey, players: players.map(({ name: playerName, tier, isMe }) => ({ name: playerName, tier, isMe })) })
      navigate(`/session/${sessionId}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not create the session.')
    } finally { setSubmitting(false) }
  }

  return (
    <div className="app-page setup-page">
      <Header navigate={navigate} onProfile={onProfile} compact />
      <main className="setup-main">
        <button className="back-link" onClick={() => navigate('/')}><Icon name="back" size={18} /> Back to home</button>
        <div className="setup-title"><div><p className="eyebrow">New session</p><h1>Set up your open play.</h1><p>A few quick details, then it’s game time.</p></div><div className="setup-step"><strong>01</strong><span>Session setup</span></div></div>
        <form onSubmit={submit}>
          <section className="form-section"><div className="form-section-title"><span>1</span><div><h2>Session details</h2><p>Give your session a name and choose how you’ll play.</p></div></div>
            <div className="field"><label htmlFor="session-name">Session name</label><input id="session-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Friday night open play" required /><small>Something your players will recognize.</small></div>
            <div className="field"><label>Format</label><div className="option-grid format-grid"><OptionCard selected={format === 'singles'} onClick={() => setFormat('singles')} icon={singleIcon} title="Singles" text="1 vs 1" /><OptionCard selected={format === 'doubles'} onClick={() => setFormat('doubles')} icon={doubleIcon} title="Doubles" text="2 vs 2" /></div></div>
            <div className="field compact-field"><label htmlFor="courts">Courts available</label><div className="stepper"><button type="button" onClick={() => setCourtCount((value) => Math.max(1, value - 1))}>−</button><strong>{courtCount}</strong><button type="button" onClick={() => setCourtCount((value) => Math.min(12, value + 1))}>+</button></div><small id="courts">You can run up to 12 courts.</small></div>
          </section>

          <section className="form-section"><div className="form-section-title"><span>2</span><div><h2>Match rules</h2><p>Choose how games end and what gets recorded.</p></div></div>
            <div className="two-fields"><div className="field"><label htmlFor="points">Points to win</label><select id="points" value={pointsToWin} onChange={(event) => setPointsToWin(Number(event.target.value))}><option value="11">11 points</option><option value="15">15 points</option><option value="21">21 points</option></select></div><div className="field"><label htmlFor="win-by">Win by</label><select id="win-by" value={winBy} onChange={(event) => setWinBy(Number(event.target.value))}><option value="1">1 point</option><option value="2">2 points</option></select></div></div>
            <div className="field"><label>Score tracking</label><div className="segmented"><button type="button" className={scoreTracking === 'winner' ? 'active' : ''} onClick={() => setScoreTracking('winner')}><Icon name="trophy" /> Winner only</button><button type="button" className={scoreTracking === 'score' ? 'active' : ''} onClick={() => setScoreTracking('score')}><Icon name="chart" /> Track full score</button></div></div>
            <div className="field"><label>Player game limit</label><div className="segmented"><button type="button" className={gameLimit === null ? 'active' : ''} onClick={() => setGameLimit(null)}>No limit</button><button type="button" className={gameLimit !== null ? 'active' : ''} onClick={() => setGameLimit(gameLimit ?? 4)}>Set limit</button>{gameLimit !== null && <input aria-label="Games per player" type="number" min="1" max="20" value={gameLimit} onChange={(event) => setGameLimit(Number(event.target.value))} />}</div></div>
          </section>

          <section className="form-section player-section"><div className="form-section-title"><span>3</span><div><h2>Add players</h2><p>Type each name and choose a skill level. No suggested names—your roster starts blank.</p></div></div>
            {recentPlayers?.length ? <div className="recent-player-suggestion">
              <div className="recent-player-copy"><span className="recent-player-avatars">{recentPlayers.slice(0, 4).map((player, index) => <i className={playerColors[index % playerColors.length]} key={`${player.name}-${index}`}>{player.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</i>)}{recentPlayers.length > 4 && <i>+{recentPlayers.length - 4}</i>}</span><span><strong>Playing with the same crew?</strong><small>Add players from your recent hosted sessions.</small></span></div>
              <button type="button" onClick={addRecentPlayers} disabled={!availableRecentPlayers.length}>{availableRecentPlayers.length ? <><Icon name="plus" size={17} /> Add all again</> : <><Icon name="check" size={17} /> All added</>}</button>
            </div> : null}
            <div className="player-builder">
              <label htmlFor="new-player-name">Add a player</label>
              <input id="new-player-name" value={newPlayerName} onChange={(event) => { setNewPlayerName(event.target.value); setPlayerError('') }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addPlayer() } }} placeholder="Type a player name" autoComplete="off" />
              <div className="player-builder-actions">
                <div className="skill-slider"><div><label htmlFor="new-player-tier">Skill</label><strong>{newPlayerTier} · {tierRatings[newPlayerTier]}</strong></div><input id="new-player-tier" type="range" min="0" max={tiers.length - 1} step="1" value={tiers.indexOf(newPlayerTier)} onChange={(event) => setNewPlayerTier(tiers[Number(event.target.value)])} aria-valuetext={`${newPlayerTier}, rating ${tierRatings[newPlayerTier]}`} /><div className="skill-ticks" aria-hidden="true">{tiers.map((tier) => <i key={tier} />)}</div></div>
                <button type="button" className="player-add-button" onClick={addPlayer}><Icon name="plus" size={24} /> Add</button>
              </div>
              {playerError && <small className="player-entry-error">{playerError}</small>}
            </div>
            <div className="added-player-heading"><strong>{players.length ? `${players.length} player${players.length === 1 ? '' : 's'} added` : 'No players added yet'}</strong>{players.length ? <span>Mark yourself to save matches to your guest profile.</span> : <span>Add players one at a time above.</span>}</div>
            {players.length ? <div className="added-player-list">{players.map((player, index) => <div className="added-player" key={player.id}><span className={`player-seed ${playerColors[index % playerColors.length]}`}>{player.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span className="added-player-name"><strong>{player.name}</strong><small>{player.tier} · {tierRatings[player.tier]}</small></span><button type="button" className={`player-self-button ${player.isMe ? 'active' : ''}`} onClick={() => updatePlayer(player.id, { isMe: !player.isMe })}>{player.isMe && <Icon name="check" size={14} />}{player.isMe ? 'You' : 'Mark as you'}</button><button type="button" className="remove-player" onClick={() => setPlayers((current) => current.filter((item) => item.id !== player.id))} aria-label={`Remove ${player.name}`}><Icon name="trash" size={17} /></button></div>)}</div> : null}
          </section>
          {error && <p className="form-error">{error}</p>}
          <div className="form-submit"><div><span className="tiny-court" /><span><strong>Ready when you are.</strong><small>You can add more players later.</small></span></div><button className="button button-primary" disabled={submitting}>{submitting ? 'Creating…' : 'Create session'} {!submitting && <Icon name="arrow" size={18} />}</button></div>
        </form>
      </main>
    </div>
  )
}

function FinishMatchModal({ match, players, trackScore, onSubmit, busy }: { match: { teamA: Id<'players'>[]; teamB: Id<'players'>[] }; players: Array<{ _id: Id<'players'>; name: string }>; trackScore: boolean; onSubmit: (winner: 'A' | 'B', scoreA: number | null, scoreB: number | null) => void; busy: boolean }) {
  const [winner, setWinner] = useState<'A' | 'B'>('A')
  const [scoreA, setScoreA] = useState(11)
  const [scoreB, setScoreB] = useState(7)
  const names = (ids: Id<'players'>[]) => ids.map((id) => players.find((p) => p._id === id)?.name.split(' ')[0]).join(' & ')
  return <div className="finish-modal"><p className="eyebrow">Finish match</p><h2>Who took the win?</h2><p id="finish-match-description" className="finish-description">Choose the winning team, then save the result to rotate the queue.</p><div className="winner-options"><button className={winner === 'A' ? 'selected' : ''} onClick={() => setWinner('A')}><span>A</span><strong>{names(match.teamA)}</strong>{winner === 'A' && <Icon name="check" />}</button><button className={winner === 'B' ? 'selected' : ''} onClick={() => setWinner('B')}><span>B</span><strong>{names(match.teamB)}</strong>{winner === 'B' && <Icon name="check" />}</button></div>{trackScore && <div className="score-inputs"><label>Final score</label><div><input type="number" min="0" value={scoreA} onChange={(e) => setScoreA(Number(e.target.value))} /><span>—</span><input type="number" min="0" value={scoreB} onChange={(e) => setScoreB(Number(e.target.value))} /></div></div>}<button className="button button-primary full-button" disabled={busy} onClick={() => onSubmit(winner, trackScore ? scoreA : null, trackScore ? scoreB : null)}>{busy ? 'Saving…' : 'Save result & rotate'} <Icon name="arrow" /></button></div>
}

function EndSessionConfirm({ activeMatches, busy, onCancel, onConfirm }: { activeMatches: number; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const blocked = activeMatches > 0
  return <div className="end-session-modal"><span className="end-session-icon"><Icon name="close" size={22} /></span><p className="eyebrow">End session</p><h2>Wrap up this session?</h2><p id="end-session-description">{blocked ? `There ${activeMatches === 1 ? 'is' : 'are'} still ${activeMatches} active match${activeMatches === 1 ? '' : 'es'}. Finish ${activeMatches === 1 ? 'it' : 'them'} before ending the session.` : 'This locks the courts and queue, then publishes the final winner, leaderboard, and player match histories.'}</p><div className="end-session-actions"><button type="button" className="button button-light" onClick={onCancel}>Keep playing</button><button type="button" className="button end-session-confirm" onClick={onConfirm} disabled={blocked || busy}>{blocked ? 'Finish matches first' : busy ? 'Ending…' : 'Yes, end session'}</button></div></div>
}

function SessionPage({ sessionId, navigate, onProfile, guestKey }: { sessionId: string; navigate: (path: string) => void; onProfile: () => void; guestKey: string }) {
  const data = useQuery(api.queue.getSession, { sessionId: sessionId as Id<'sessions'> })
  const startNext = useMutation(api.queue.startNextMatch)
  const complete = useMutation(api.queue.completeMatch)
  const editMatchLineup = useMutation(api.queue.editMatchLineup)
  const addPlayerMutation = useMutation(api.queue.addPlayer)
  const setPlayerAvailabilityMutation = useMutation(api.queue.setPlayerAvailability)
  const updatePlayerRecordMutation = useMutation(api.queue.updatePlayerRecord)
  const updatePlayerTierMutation = useMutation(api.queue.updatePlayerTier)
  const removePlayerMutation = useMutation(api.queue.removePlayer)
  const addCourtMutation = useMutation(api.queue.addCourt)
  const removeCourtMutation = useMutation(api.queue.removeCourt)
  const endSessionMutation = useMutation(api.queue.endSession)
  const [busyCourt, setBusyCourt] = useState<number | null>(null)
  const [addingCourt, setAddingCourt] = useState(false)
  const [removingCourt, setRemovingCourt] = useState<number | null>(null)
  const [finishingId, setFinishingId] = useState<Id<'matches'> | null>(null)
  const [editingId, setEditingId] = useState<Id<'matches'> | null>(null)
  const [saving, setSaving] = useState(false)
  const [savingLineup, setSavingLineup] = useState(false)
  const [notice, setNotice] = useState('')
  const [newPlayer, setNewPlayer] = useState('')
  const [newTier, setNewTier] = useState<Tier>('Beginner')
  const [busyPlayer, setBusyPlayer] = useState<Id<'players'> | null>(null)
  const [endConfirmOpen, setEndConfirmOpen] = useState(false)
  const [endingSession, setEndingSession] = useState(false)
  const [selectedPlayerId, setSelectedPlayerId] = useState<Id<'players'> | null>(null)

  const activeMatches = useMemo(() => data?.matches.filter((match) => match.status === 'playing') ?? [], [data?.matches])
  const activePlayerIds = useMemo(() => new Set(activeMatches.flatMap((match) => [...match.teamA, ...match.teamB])), [activeMatches])
  const queuedPlayers = useMemo(() => data?.players
    .filter((player) => player.queued)
    .sort((left, right) => left.queuePosition - right.queuePosition) ?? [], [data?.players])
  const sittingOutPlayers = useMemo(() => data?.players
    .filter((player) => !player.queued && !activePlayerIds.has(player._id))
    .sort((left, right) => left.queuePosition - right.queuePosition) ?? [], [activePlayerIds, data?.players])
  const completedMatches = data?.matches.filter((match) => match.status === 'completed') ?? []
  const upNextPlayerIds = useMemo(() => new Set(data?.rotation.suggestedMatch
    ? [...data.rotation.suggestedMatch.teamA, ...data.rotation.suggestedMatch.teamB]
    : []), [data?.rotation.suggestedMatch])
  const currentMatch = activeMatches.find((match) => match._id === finishingId)
  const editingMatch = activeMatches.find((match) => match._id === editingId)
  const editableLineupPlayers = useMemo(() => {
    if (!data || !editingMatch) return []
    const currentPlayerIds = new Set([...editingMatch.teamA, ...editingMatch.teamB])
    const playersOnOtherCourts = new Set(activeMatches
      .filter((match) => match._id !== editingMatch._id)
      .flatMap((match) => [...match.teamA, ...match.teamB]))
    return data.players.filter((player) => currentPlayerIds.has(player._id)
      || (player.queued
        && !playersOnOtherCourts.has(player._id)
        && (data.session.gameLimit === null || player.gamesPlayed < data.session.gameLimit || player.gameLimitOverride === true)))
  }, [activeMatches, data, editingMatch])
  const selectedPlayer = data?.players.find((player) => player._id === selectedPlayerId)
  const start = async (courtNumber: number) => { setNotice(''); setBusyCourt(courtNumber); try { await startNext({ sessionId: sessionId as Id<'sessions'>, ownerKey: guestKey, courtNumber }) } catch (error) { setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not start a match.') } finally { setBusyCourt(null) } }
  const finish = async (winner: 'A' | 'B', scoreA: number | null, scoreB: number | null) => { if (!finishingId) return; setSaving(true); try { await complete({ matchId: finishingId, ownerKey: guestKey, winner, scoreA, scoreB }); setFinishingId(null) } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save the result.') } finally { setSaving(false) } }
  const saveLineup = async (teamA: Id<'players'>[], teamB: Id<'players'>[]) => {
    if (!editingId) return
    setNotice('')
    setSavingLineup(true)
    try {
      await editMatchLineup({ matchId: editingId, ownerKey: guestKey, teamA, teamB })
      setEditingId(null)
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not update the lineup.')
    } finally {
      setSavingLineup(false)
    }
  }
  const add = async (event: FormEvent) => { event.preventDefault(); if (!newPlayer.trim()) return; try { await addPlayerMutation({ sessionId: sessionId as Id<'sessions'>, ownerKey: guestKey, name: newPlayer, tier: newTier }); setNewPlayer('') } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not add player.') } }
  const editPlayer = async (playerId: Id<'players'>, name: string, wins: number, losses: number) => {
    setNotice('')
    setBusyPlayer(playerId)
    try {
      await updatePlayerRecordMutation({ playerId, ownerKey: guestKey, name, wins, losses })
      return true
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not update the player.')
      return false
    } finally {
      setBusyPlayer(null)
    }
  }
  const changePlayerTier = async (playerId: Id<'players'>, tier: Tier) => {
    setNotice('')
    setBusyPlayer(playerId)
    try {
      await updatePlayerTierMutation({ playerId, ownerKey: guestKey, tier })
      return true
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not update the player tier.')
      return false
    } finally {
      setBusyPlayer(null)
    }
  }
  const changePlayerAvailability = async (playerId: Id<'players'>, available: boolean) => {
    setNotice('')
    setBusyPlayer(playerId)
    try {
      await setPlayerAvailabilityMutation({ playerId, ownerKey: guestKey, available })
      return true
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not update player availability.')
      return false
    } finally {
      setBusyPlayer(null)
    }
  }
  const deletePlayer = async (playerId: Id<'players'>) => {
    setNotice('')
    setBusyPlayer(playerId)
    try {
      await removePlayerMutation({ playerId, ownerKey: guestKey })
      return true
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not delete the player.')
      return false
    } finally {
      setBusyPlayer(null)
    }
  }
  const addCourt = async () => {
    setNotice('')
    setAddingCourt(true)
    try {
      await addCourtMutation({ sessionId: sessionId as Id<'sessions'>, ownerKey: guestKey })
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not add the court.')
    } finally {
      setAddingCourt(false)
    }
  }
  const removeCourt = async (courtNumber: number) => {
    setNotice('')
    setRemovingCourt(courtNumber)
    try {
      await removeCourtMutation({ sessionId: sessionId as Id<'sessions'>, ownerKey: guestKey, courtNumber })
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not remove the court.')
    } finally {
      setRemovingCourt(null)
    }
  }
  const endSession = async () => {
    setNotice('')
    setEndingSession(true)
    try {
      await endSessionMutation({ sessionId: sessionId as Id<'sessions'>, ownerKey: guestKey })
      setEndConfirmOpen(false)
    } catch (error) {
      setNotice(error instanceof Error ? error.message.replace(/^.*Uncaught Error:\s*/, '') : 'Could not end the session.')
    } finally {
      setEndingSession(false)
    }
  }

  if (data === undefined) return <div className="loading-screen"><span className="brand-mark"><span /></span><p>Setting up the courts…</p></div>
  if (data === null) return <div className="not-found"><h1>Session not found.</h1><button className="button button-primary" onClick={() => navigate('/')}>Back home</button></div>
  return <div className="app-page session-page">
    <Header navigate={navigate} onProfile={onProfile} compact />
    <main className="session-main">
      <div className="session-heading">
        <div>
          <button className="back-link" onClick={() => navigate(data.session.status === 'ended' ? '/#session-history' : '/')}><Icon name="back" size={18} /> All sessions</button>
          <div className="session-title-line"><h1>{data.session.name}</h1><span className={`active-tag ${data.session.status === 'ended' ? 'ended' : ''}`}><i /> {data.session.status === 'ended' ? 'Ended' : 'Active'}</span></div>
          <p>{data.session.format === 'doubles' ? 'Doubles' : 'Singles'} · First to {data.session.pointsToWin}, win by {data.session.winBy} · {data.session.courtCount} courts</p>
        </div>
        <div className="session-heading-actions">
          <div className="session-summary"><div><strong>{activeMatches.length}</strong><span>Playing</span></div><div><strong>{data.session.status === 'ended' ? data.players.length : queuedPlayers.length}</strong><span>{data.session.status === 'ended' ? 'Players' : 'In queue'}</span></div><div><strong>{completedMatches.length}</strong><span>Finished</span></div></div>
          {data.session.status === 'active' && <button type="button" className="end-session-button" onClick={() => setEndConfirmOpen(true)}>End session</button>}
        </div>
      </div>

      {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice('')}><Icon name="close" size={16} /></button></div>}

      {data.session.status === 'ended' ? <div className="wrapped-layout">
        <SessionWrapped session={data.session} players={data.players} completedMatches={completedMatches.length} onPlayerClick={setSelectedPlayerId} />
        <SessionLeaderboard players={data.players} final onPlayerClick={setSelectedPlayerId} />
      </div> : <div className="session-layout">
        <section className="courts-column"><div className="column-head"><div><h2>Courts</h2><p>Assign, start, and record each match.</p></div><div className="court-head-actions"><span>{activeMatches.length} of {data.session.courtCount} active</span><button type="button" className="add-court-button" onClick={addCourt} disabled={addingCourt || data.session.courtCount >= 12}><Icon name="plus" size={17} /> {addingCourt ? 'Adding…' : 'Add court'}</button></div></div><div className="courts-grid">{Array.from({ length: data.session.courtCount }, (_, index) => { const courtNumber = index + 1; const match = activeMatches.find((item) => item.courtNumber === courtNumber); return <LiveCourtCard key={courtNumber} courtNumber={courtNumber} match={match} players={data.players} onStart={() => start(courtNumber)} onEdit={() => match && setEditingId(match._id)} onFinish={() => match && setFinishingId(match._id)} onRemove={() => removeCourt(courtNumber)} busy={busyCourt === courtNumber} removing={removingCourt === courtNumber} canRemove={data.session.courtCount > 1 && !match} /> })}</div></section>
        <aside className="queue-column"><div className="queue-header"><div><p className="eyebrow">Rotation{data.rotation.round ? ` · Round ${data.rotation.round}` : ''}</p><h2>Player queue</h2></div><span>{queuedPlayers.length}</span></div><div className="queue-list">{queuedPlayers.length ? queuedPlayers.map((player, index) => <div className="queue-player" key={player._id}><strong className="queue-position">{index + 1}</strong><span className={`player-seed ${playerColors[index % playerColors.length]}`}>{player.initials}</span><button type="button" className="queue-player-name queue-player-profile-button" onClick={() => setSelectedPlayerId(player._id)} aria-label={`View ${player.name}'s session profile`}><strong>{player.name}</strong><small>{player.tier} · {player.gamesPlayed}G · {player.wins}W {player.losses}L</small></button>{upNextPlayerIds.has(player._id) && <span className="up-next-tag">UP NEXT</span>}<PlayerQueueMenu playerName={player.name} tier={player.tier} wins={player.wins} losses={player.losses} availability="queued" busy={busyPlayer === player._id} onEdit={(name, wins, losses) => editPlayer(player._id, name, wins, losses)} onAvailabilityChange={(available) => changePlayerAvailability(player._id, available)} onTierChange={(tier) => changePlayerTier(player._id, tier)} onDelete={() => deletePlayer(player._id)} /></div>) : <div className="empty-queue"><Icon name="clock" /><p>Everyone is on court or sitting out.</p></div>}</div><form className="quick-add" onSubmit={add}><h3><Icon name="plus" size={17} /> Add a player</h3><div><input value={newPlayer} onChange={(e) => setNewPlayer(e.target.value)} placeholder="Player name" aria-label="New player name" /><select value={newTier} onChange={(e) => setNewTier(e.target.value as Tier)} aria-label="New player tier">{tiers.map((tier) => <option key={tier}>{tier}</option>)}</select><button type="submit" aria-label="Add player"><Icon name="arrow" size={17} /></button></div></form><div className="bench"><h3>Playing now</h3>{data.players.filter((player) => activePlayerIds.has(player._id)).map((player) => <button type="button" key={player._id} onClick={() => setSelectedPlayerId(player._id)} aria-label={`View ${player.name}'s session profile`}><i className={`player-seed ${playerColors[data.players.indexOf(player) % playerColors.length]}`}>{player.initials}</i>{player.name}</button>)}</div>{sittingOutPlayers.length > 0 && <div className="sitting-out"><div className="sitting-out-head"><h3>Sitting out</h3><span>{sittingOutPlayers.length}</span></div><div className="sitting-out-list">{sittingOutPlayers.map((player, index) => <div className="queue-player sitting-out-player" key={player._id}><span className="sitting-out-mark" aria-hidden="true"><i /><i /></span><span className={`player-seed ${playerColors[(queuedPlayers.length + index) % playerColors.length]}`}>{player.initials}</span><button type="button" className="queue-player-name queue-player-profile-button" onClick={() => setSelectedPlayerId(player._id)} aria-label={`View ${player.name}'s session profile`}><strong>{player.name}</strong><small>{player.tier} · {player.gamesPlayed}G · {player.wins}W {player.losses}L</small></button><span className="sitting-out-tag">{data.session.gameLimit !== null && player.gamesPlayed >= data.session.gameLimit && player.gameLimitOverride !== true ? 'LIMIT' : 'OUT'}</span><PlayerQueueMenu playerName={player.name} tier={player.tier} wins={player.wins} losses={player.losses} availability="sitting-out" busy={busyPlayer === player._id} onEdit={(name, wins, losses) => editPlayer(player._id, name, wins, losses)} onAvailabilityChange={(available) => changePlayerAvailability(player._id, available)} onTierChange={(tier) => changePlayerTier(player._id, tier)} onDelete={() => deletePlayer(player._id)} /></div>)}</div></div>}</aside>
        <SessionLeaderboard players={data.players} onPlayerClick={setSelectedPlayerId} />
      </div>}
    </main>

    <CenterMorphModal open={Boolean(editingMatch)} onOpenChange={(open) => { if (!open) setEditingId(null) }} ariaLabel="Edit lineup" ariaDescribedBy="edit-lineup-description">{editingMatch && <EditLineupModal key={editingMatch._id} courtNumber={editingMatch.courtNumber} format={data.session.format} match={editingMatch} players={editableLineupPlayers} busy={savingLineup} onSubmit={saveLineup} />}</CenterMorphModal>
    <CenterMorphModal open={Boolean(currentMatch)} onOpenChange={(open) => { if (!open) setFinishingId(null) }} ariaLabel="Finish match" ariaDescribedBy="finish-match-description">{currentMatch && <FinishMatchModal match={currentMatch} players={data.players} trackScore={data.session.scoreTracking === 'score'} onSubmit={finish} busy={saving} />}</CenterMorphModal>
    <CenterMorphModal open={endConfirmOpen} onOpenChange={setEndConfirmOpen} ariaLabel="Confirm end session" ariaDescribedBy="end-session-description"><EndSessionConfirm activeMatches={activeMatches.length} busy={endingSession} onCancel={() => setEndConfirmOpen(false)} onConfirm={endSession} /></CenterMorphModal>
    <CenterMorphModal open={Boolean(selectedPlayer)} onOpenChange={(open) => { if (!open) setSelectedPlayerId(null) }} ariaLabel={selectedPlayer ? `${selectedPlayer.name} session profile` : 'Player session profile'}>{selectedPlayer && <SessionPlayerProfile player={selectedPlayer} players={data.players} matches={data.matches} onPlayerClick={setSelectedPlayerId} />}</CenterMorphModal>
  </div>
}

function App() {
  const { route, navigate } = useRoute()
  const [guestKey] = useState(getGuestKey)
  const [profileOpen, setProfileOpen] = useState(false)
  return <>{route.page === 'home' && <LandingPage navigate={navigate} onProfile={() => setProfileOpen(true)} guestKey={guestKey} />}{route.page === 'create' && <CreateSessionPage navigate={navigate} onProfile={() => setProfileOpen(true)} guestKey={guestKey} />}{route.page === 'session' && <SessionPage sessionId={route.id} navigate={navigate} onProfile={() => setProfileOpen(true)} guestKey={guestKey} />}{profileOpen && <ProfilePanel guestKey={guestKey} onClose={() => setProfileOpen(false)} />}</>
}

export default App
