// paceline-social.jsx — Activity Feed · Group Run Lobby · Live Spectator · Friend Profile

// ─────────────────────────────────────────────────────────────
// Activity Feed
// ─────────────────────────────────────────────────────────────
function PaceFeed() {
  const items = [
    {
      id: 1, name: 'Kai', initials: 'K', color: PACE.pink,
      type: 'loop', when: '12 min ago',
      title: 'Got 32 of your blocks back 😤',
      km: '6.4', cells: '+32', pace: '5:48',
      reactions: { '👏': 14, '💪': 6, '🔥': 3 },
      yourReaction: '🔥', comments: 4, attack: true,
    },
    {
      id: 2, name: 'Nora', initials: 'N', color: PACE.violet,
      type: 'group', when: '2 hours ago',
      title: 'Cedar Park 5K with 3 others',
      km: '5.1', cells: '+18', pace: '5:12', members: ['N','L','S','M'],
      reactions: { '👏': 22, '💪': 11 }, yourReaction: '👏', comments: 7,
    },
    {
      id: 3, name: 'Leo', initials: 'L', color: PACE.yellow,
      type: 'streak', when: 'Yesterday',
      title: 'Day 14 — streak unbroken',
      km: '3.2', pace: '6:42', streak: 14,
      reactions: { '🔥': 9 }, comments: 0,
    },
  ];

  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '18px 18px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${PACE.border}` }}>
          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 24, letterSpacing: '-0.03em' }}>Feed</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <PChip kind="orange" size="sm">Friends</PChip>
            <PChip kind="ghost" size="sm">Team</PChip>
            <PChip kind="ghost" size="sm">Region</PChip>
          </div>
        </div>

        {/* Feed scroller */}
        <div style={{ flex: 1, overflow: 'auto', padding: '12px 14px 8px' }}>
          {items.map(it => <FeedCard key={it.id} it={it} />)}
        </div>

        <PaceTabBar active="board" />
      </div>
    </AndroidDevice>
  );
}

function FeedCard({ it }) {
  return (
    <div style={{
      marginBottom: 12, borderRadius: 14,
      background: PACE.surface, border: `1px solid ${it.attack ? 'rgba(255,62,165,0.35)' : PACE.border}`,
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{ padding: '12px 14px 8px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <Avatar initials={it.initials} color={it.color} size={32} dark />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14, display: 'flex', gap: 6, alignItems: 'center' }}>
            <span>{it.name}</span>
            {it.attack && <PChip kind="pink" size="sm">Attacked you</PChip>}
            {it.type === 'group' && <PChip kind="violet" size="sm">Group run</PChip>}
            {it.type === 'streak' && <PChip kind="teal" size="sm">🔥 {it.streak}</PChip>}
          </div>
          <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{it.when}</div>
        </div>
        <span style={{ color: PACE.textFaint, fontSize: 18, fontWeight: 700 }}>⋯</span>
      </div>

      <div style={{ padding: '0 14px 10px', fontSize: 14, color: PACE.text }}>{it.title}</div>

      {/* Mini map / route preview */}
      <div style={{ margin: '0 14px', borderRadius: 10, overflow: 'hidden', position: 'relative', background: PACE.bg, border: `1px solid ${PACE.border}` }}>
        <svg width="100%" height="110" viewBox="0 0 320 110" style={{ display: 'block' }}>
          <rect width="320" height="110" fill={PACE.bg} />
          {/* hex backdrop */}
          {[0,1,2,3,4,5,6,7].map(i => (
            [0,1,2].map(j => (
              <polygon key={`${i}-${j}`} points={pointyHex(20 + i * 38, 20 + j * 36, 18)} fill="rgba(255,255,255,0.02)" stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
            ))
          ))}
          {/* route */}
          {it.type === 'loop' && (
            <path d="M 40 80 Q 30 30 110 25 Q 220 18 270 55 Q 290 95 200 95 Q 90 95 40 80 Z" fill="rgba(255,62,165,0.10)" stroke={it.color} strokeWidth="3" strokeLinecap="round" />
          )}
          {it.type === 'group' && (
            <path d="M 30 90 Q 90 30 180 50 Q 250 70 290 30" fill="none" stroke={it.color} strokeWidth="3" strokeLinecap="round" />
          )}
          {it.type === 'streak' && (
            <path d="M 20 95 L 70 80 L 130 60 L 200 50 L 290 25" fill="none" stroke={it.color} strokeWidth="3" strokeLinecap="round" />
          )}
        </svg>
      </div>

      {/* Stat strip */}
      <div style={{ display: 'flex', padding: '12px 14px 4px', gap: 16 }}>
        <FeedStat v={it.km} l="km" />
        <FeedStat v={it.pace} l="/km" />
        {it.cells && <FeedStat v={it.cells} l="cells" color={PACE.orange} />}
        {it.streak && <FeedStat v={`🔥${it.streak}`} l="day streak" color={PACE.teal} />}
      </div>

      {/* Reactions row */}
      <div style={{ padding: '8px 12px 12px', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {['👏','💪','🔥','🤯','⚡'].map(em => {
          const count = it.reactions?.[em];
          const active = it.yourReaction === em;
          return (
            <button key={em} style={{
              padding: '5px 9px', borderRadius: 999,
              background: active ? 'rgba(255,107,26,0.15)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${active ? 'rgba(255,107,26,0.5)' : PACE.border}`,
              color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 600,
              display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer',
            }}>
              <span>{em}</span>
              {count && <span style={{ color: active ? PACE.orange : PACE.textDim }}>{count}</span>}
            </button>
          );
        })}
        <div style={{ flex: 1 }} />
        <PChip kind="ghost" size="sm">💬 {it.comments}</PChip>
      </div>
    </div>
  );
}
function FeedStat({ v, l, color = PACE.text }) {
  return (
    <div>
      <Jersey size={16} color={color}>{v}</Jersey>
      <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Group Run Lobby
// ─────────────────────────────────────────────────────────────
function PaceGroupLobby() {
  const members = [
    { initials: 'KS', name: 'You',    color: PACE.orange, ready: true,  host: true },
    { initials: 'N',  name: 'Nora',   color: PACE.violet, ready: true },
    { initials: 'L',  name: 'Leo',    color: PACE.yellow, ready: true },
    { initials: 'S',  name: 'Sage',   color: PACE.teal,   ready: false },
    { initials: 'M',  name: 'Mira',   color: PACE.pink,   ready: false },
  ];
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 20px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Group run</div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 26, letterSpacing: '-0.03em' }}>Lobby</div>
          </div>
          <PChip kind="ghost" size="sm">Leave</PChip>
        </div>

        {/* Invite code card */}
        <div style={{ margin: '0 16px', borderRadius: 18, background: PACE.surface, border: `1px solid ${PACE.borderHi}`, padding: '18px 20px', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', right: -50, top: -50, width: 180, height: 180, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,107,26,0.18), transparent 70%)' }} />
          <div style={{ position: 'relative' }}>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Invite code · share with friends</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
              <Jersey size={42} color={PACE.orange}>K4R-9XQ2</Jersey>
              <div style={{ flex: 1 }} />
              <button style={{ padding: '8px 12px', borderRadius: 8, background: PACE.surface2, border: `1px solid ${PACE.border}`, color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Copy</button>
            </div>
            <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: PACE.bg, fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.04em' }}>
              <span style={{ color: PACE.teal }}>JOINT CAPTURE</span> · Co-members near a captured cell within ±60s get a stats credit
            </div>
          </div>
        </div>

        {/* Members */}
        <div style={{ padding: '16px 20px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 15 }}>The pack · {members.length}</div>
            <span style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{members.filter(m => m.ready).length} ready</span>
          </div>
          {members.map((m, i) => (
            <div key={m.initials} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '11px 0', borderTop: i === 0 ? 'none' : `1px solid ${PACE.border}`,
            }}>
              <Avatar initials={m.initials} color={m.color} size={32} dark />
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontFamily: PACE.display, fontWeight: 600, fontSize: 14 }}>{m.name}</span>
                  {m.host && <PChip kind="orange" size="sm">Host</PChip>}
                </div>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: 1 }}>
                  Team {m.color === PACE.orange ? 'Orange' : m.color === PACE.violet ? 'Violet' : m.color === PACE.yellow ? 'Yellow' : m.color === PACE.teal ? 'Teal' : 'Pink'}
                </div>
              </div>
              <PChip kind={m.ready ? 'teal' : 'ghost'} size="sm">{m.ready ? '● Ready' : 'Waiting'}</PChip>
            </div>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        <div style={{ padding: '0 16px 16px' }}>
          <button style={{
            width: '100%', padding: '17px 0', border: 'none', borderRadius: 14,
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 18,
            letterSpacing: '-0.01em', textTransform: 'uppercase',
            boxShadow: `0 8px 22px rgba(255,107,26,0.30)`,
          }}>Start when all ready →</button>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Live Spectator — watching a friend run
// ─────────────────────────────────────────────────────────────
function PaceSpectator() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Map */}
        <div style={{ position: 'absolute', inset: 0 }}>
          <HexMap width={360} height={780} r={30} pointy palette={PACE_OWNERS}
            ownership={makeOwnership({ centerCol: 5, centerRow: 5, claimRadius: 1.2 })}
            bg={PACE.bg} showStreets={true} glowKey="rivalB" />
          <svg width="360" height="780" viewBox="0 0 360 780" style={{ position: 'absolute', inset: 0 }}>
            <defs><filter id="specglow"><feGaussianBlur stdDeviation="4"/></filter></defs>
            <path d="M 90 480 Q 120 400 200 360 Q 280 330 290 240" stroke={PACE.violet} strokeWidth="12" opacity="0.30" filter="url(#specglow)" fill="none" strokeLinecap="round" />
            <path d="M 90 480 Q 120 400 200 360 Q 280 330 290 240" stroke={PACE.violet} strokeWidth="4" fill="none" strokeLinecap="round" />
            <circle cx="290" cy="240" r="12" fill="#fff" />
            <circle cx="290" cy="240" r="9"  fill={PACE.violet} />
            <circle cx="290" cy="240" r="22" fill="none" stroke={PACE.violet} strokeWidth="1.5">
              <animate attributeName="r" values="11;34;11" dur="2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.95;0;0.95" dur="2s" repeatCount="indefinite" />
            </circle>
          </svg>
        </div>

        {/* Header card */}
        <div style={{ position: 'relative', zIndex: 5, margin: '16px 14px 0', padding: '12px 14px', borderRadius: 14,
          background: 'rgba(11,13,18,0.85)', backdropFilter: 'blur(24px)',
          border: `1px solid ${PACE.borderHi}`,
          display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar initials="N" color={PACE.violet} size={42} dark />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 15 }}>Watching Nora</span>
              <PChip kind="orange" size="sm">● Live</PChip>
            </div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>5s · position TTL 60s</div>
          </div>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: PACE.surface, border: `1px solid ${PACE.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: PACE.text, fontSize: 14 }}>✕</div>
        </div>

        <div style={{ flex: 1 }} />

        {/* Bottom stats card */}
        <div style={{ position: 'relative', zIndex: 5, margin: '0 14px 14px', padding: '16px 18px', borderRadius: 18,
          background: 'rgba(11,13,18,0.85)', backdropFilter: 'blur(24px)',
          border: `1px solid ${PACE.borderHi}` }}>
          <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Nora · live</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
            <Jersey size={56} color={PACE.text}>18:42</Jersey>
            <PChip kind="violet" size="sm">Loop run</PChip>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, marginTop: 14, background: PACE.border, borderRadius: 10, overflow: 'hidden', border: `1px solid ${PACE.border}` }}>
            {[['3.18','km'],['5:54','/km'],['142','bpm'],['+12','cells']].map(([v, l]) => (
              <div key={l} style={{ background: PACE.surface, padding: '10px 10px 8px' }}>
                <Jersey size={16} color={PACE.text}>{v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <button style={{ flex: 1, padding: '12px 0', borderRadius: 10, background: PACE.surface, border: `1px solid ${PACE.border}`, color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>👏 Cheer</button>
            <button style={{ flex: 1, padding: '12px 0', borderRadius: 10, background: PACE.surface, border: `1px solid ${PACE.border}`, color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>📣 Push pace</button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

Object.assign(window, { PaceFeed, FeedCard, FeedStat, PaceGroupLobby, PaceSpectator });
