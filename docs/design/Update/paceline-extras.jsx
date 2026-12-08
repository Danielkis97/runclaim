// paceline-extras.jsx — Team Picker · Notification Inbox · Mode Toggle Home · Touch-Capture Live

// ─────────────────────────────────────────────────────────────
// Team Picker (onboarding step) — 4 colour teams
// ─────────────────────────────────────────────────────────────
function PaceTeamPicker() {
  const teams = [
    { id: 'orange', name: 'Orange', color: PACE.orange, motto: 'Strike first',     members: '2,184', selected: true },
    { id: 'teal',   name: 'Teal',   color: PACE.teal,   motto: 'Hold the line',   members: '1,920' },
    { id: 'violet', name: 'Violet', color: PACE.violet, motto: 'Long game',        members: '2,016' },
    { id: 'yellow', name: 'Yellow', color: PACE.yellow, motto: 'Fast and loud',   members: '1,748' },
  ];
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ position: 'absolute', width: 380, height: 380, borderRadius: '50%', right: -160, top: -80,
          background: 'radial-gradient(circle, rgba(255,107,26,0.22), transparent 65%)' }} />

        <div style={{ position: 'relative', padding: '20px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <PaceMark size={28} fg={PACE.orange} bg={PACE.bg} />
          <div style={{ display: 'flex', gap: 4 }}>
            <div style={{ width: 22, height: 3, background: 'rgba(255,255,255,0.16)', borderRadius: 2 }} />
            <div style={{ width: 22, height: 3, background: 'rgba(255,255,255,0.16)', borderRadius: 2 }} />
            <div style={{ width: 22, height: 3, background: PACE.orange, borderRadius: 2 }} />
          </div>
        </div>

        <div style={{ padding: '0 22px 16px', position: 'relative' }}>
          <PChip kind="ghost" size="sm">Step 3 of 3</PChip>
          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 38, letterSpacing: '-0.035em', lineHeight: 0.95, marginTop: 8 }}>
            Pick your<br/>team.
          </div>
          <div style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.04em', marginTop: 10, lineHeight: 1.5, textTransform: 'uppercase' }}>
            Every run scores for your team's km. Switch costs a 1-week cooldown.
          </div>
        </div>

        <div style={{ flex: 1, padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {teams.map(t => (
            <div key={t.id} style={{
              position: 'relative', padding: '16px 18px', borderRadius: 16,
              background: t.selected ? `${t.color}1F` : PACE.surface,
              border: `2px solid ${t.selected ? t.color : PACE.border}`,
              overflow: 'hidden',
            }}>
              <div style={{ position: 'absolute', right: -20, top: -20, width: 100, height: 100, borderRadius: '50%',
                background: `radial-gradient(circle, ${t.color}40, transparent 70%)` }} />
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14 }}>
                {/* jersey */}
                <div style={{ width: 54, height: 54, borderRadius: 12, background: t.color, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 26, color: '#0B0D12', letterSpacing: '-0.05em' }}>
                  {t.name[0]}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontFamily: PACE.display, fontWeight: 800, fontStyle: 'italic', fontSize: 18, letterSpacing: '-0.02em' }}>Team {t.name}</span>
                    {t.selected && <PChip kind="orange" size="sm">Selected</PChip>}
                  </div>
                  <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: 2 }}>
                    "{t.motto}" · {t.members} runners
                  </div>
                </div>
                {t.selected && (
                  <div style={{ width: 26, height: 26, borderRadius: '50%', background: t.color, color: '#0B0D12', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 900 }}>✓</div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div style={{ padding: '14px 16px 16px' }}>
          <button style={{
            width: '100%', padding: '17px 0', border: 'none', borderRadius: 14,
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 17,
            letterSpacing: '0.02em', textTransform: 'uppercase',
            boxShadow: `0 8px 22px rgba(255,107,26,0.30)`,
          }}>Join team orange →</button>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Notification Inbox — categorized rows, mark-read, unread badge
// ─────────────────────────────────────────────────────────────
function PaceInbox() {
  const items = [
    { cat: 'attack',    icon: '⚔', c: PACE.pink,   title: 'Kai took 4 of your blocks', sub: 'Cedar Park · 2h ago', unread: true, time: '2h' },
    { cat: 'achieve',   icon: '🏆', c: PACE.yellow, title: 'Half marathon unlocked',    sub: 'Lifetime distance milestone', unread: true, time: '4h' },
    { cat: 'kudos',     icon: '👏', c: PACE.orange, title: 'Nora and 11 others clapped', sub: 'Morning loop · 5.2 km', unread: true, time: '5h', merged: true },
    { cat: 'team',      icon: '🎽', c: PACE.orange, title: 'Team Orange crossed 1,200 km', sub: 'Weekly target hit · #1', unread: true, time: '1d' },
    { cat: 'goal',      icon: '🎯', c: PACE.teal,   title: 'Weekly goal complete',       sub: '57 / 57 km · streak +1',  time: '1d' },
    { cat: 'spectator', icon: '👁', c: PACE.violet, title: 'Leo is running live',        sub: 'Tap to spectate · 4:12 in', time: '2d' },
    { cat: 'streak',    icon: '🔥', c: PACE.teal,   title: 'Streak reminder',            sub: 'Run today to keep day 7', time: '3d' },
    { cat: 'plan',      icon: '📅', c: PACE.text,   title: 'Tomorrow: Intervals 6×400',  sub: 'Set for 7:00am · weekly planner', time: '3d' },
  ];
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '20px 22px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>4 unread</div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em', marginTop: 2 }}>Inbox</div>
          </div>
          <PChip kind="ghost" size="sm">Mark all read</PChip>
        </div>

        {/* Category chips */}
        <div style={{ padding: '4px 16px 12px', display: 'flex', gap: 6, overflow: 'auto' }}>
          <PChip kind="orange" size="sm">All</PChip>
          <PChip kind="ghost" size="sm">⚔ Attack</PChip>
          <PChip kind="ghost" size="sm">🏆 Achieve</PChip>
          <PChip kind="ghost" size="sm">👏 Kudos</PChip>
          <PChip kind="ghost" size="sm">🎽 Team</PChip>
          <PChip kind="ghost" size="sm">🔥 Streak</PChip>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '0 16px' }}>
          {items.map((n, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'flex-start', gap: 12,
              padding: '12px 12px', borderRadius: 10, marginBottom: 4,
              background: n.unread ? 'rgba(255,107,26,0.06)' : 'transparent',
              border: `1px solid ${n.unread ? 'rgba(255,107,26,0.18)' : PACE.border}`,
            }}>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: `${n.c}26`, border: `1px solid ${n.c}55`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{n.icon}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 13.5 }}>{n.title}</span>
                  <span style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>{n.time}</span>
                </div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 2 }}>{n.sub}</div>
                {n.merged && (
                  <div style={{ marginTop: 6, fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase' }}>x12 · merged within 5 min</div>
                )}
              </div>
              {n.unread && <div style={{ width: 8, height: 8, background: PACE.orange, borderRadius: '50%', flexShrink: 0, marginTop: 14 }} />}
            </div>
          ))}
        </div>

        <PaceTabBar active="home" />
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Home v2 — with Solo / Team / Bundesland mode toggle
// ─────────────────────────────────────────────────────────────
function PaceHomeV2() {
  const [mode, setMode] = React.useState('team'); // solo / team / region
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header w/ inbox badge */}
        <div style={{ padding: '18px 18px 6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar initials="KS" color={PACE.orange} size={36} dark />
            <div>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Team orange · 🔥6</div>
              <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 17 }}>Kira S.</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ position: 'relative' }}>
              <PIcoBtn>✉</PIcoBtn>
              <div style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, padding: '0 4px', borderRadius: 9, background: PACE.orange, color: '#0B0D12', fontFamily: PACE.mono, fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>4</div>
            </div>
            <PIcoBtn>≡</PIcoBtn>
          </div>
        </div>

        {/* Mode toggle */}
        <div style={{ padding: '10px 16px 4px', display: 'flex', gap: 1, background: PACE.border, padding: 1, margin: '8px 16px 0', borderRadius: 10, overflow: 'hidden', border: `1px solid ${PACE.border}` }}>
          {[
            { k: 'solo',   l: 'Solo',       sub: 'You' },
            { k: 'team',   l: 'Team',       sub: 'Orange' },
            { k: 'region', l: 'Bundesland', sub: 'NRW' },
          ].map(m => {
            const on = mode === m.k;
            return (
              <div key={m.k} onClick={() => setMode(m.k)} style={{
                flex: 1, padding: '9px 8px', textAlign: 'center', cursor: 'pointer',
                background: on ? PACE.orange : PACE.bg,
                color: on ? '#0B0D12' : PACE.text,
              }}>
                <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 800, fontSize: 13, letterSpacing: '-0.01em' }}>{m.l}</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 8.5, opacity: on ? 0.7 : 0.5, letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: 1 }}>{m.sub}</div>
              </div>
            );
          })}
        </div>

        {/* Hero stat — adapts to mode */}
        <div style={{ margin: '10px 16px 0', borderRadius: 16, background: PACE.surface, border: `1px solid ${PACE.border}`, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', right: -40, top: -40, width: 180, height: 180, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,107,26,0.22), transparent 70%)' }} />
          <div style={{ position: 'relative' }}>
            {mode === 'solo' && (
              <>
                <PChip kind="orange" size="sm">Turf held</PChip>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginTop: 6 }}>
                  <Jersey size={66} color={PACE.orange}>248</Jersey>
                  <div style={{ paddingBottom: 8 }}>
                    <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Blocks · 2.1 km²</div>
                  </div>
                  <div style={{ flex: 1 }} />
                  <Jersey size={20} color={PACE.teal}>+18</Jersey>
                </div>
              </>
            )}
            {mode === 'team' && (
              <>
                <PChip kind="orange" size="sm">Team orange · #1 weekly</PChip>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginTop: 6 }}>
                  <Jersey size={56} color={PACE.orange}>1,820</Jersey>
                  <div style={{ paddingBottom: 6 }}>
                    <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Team km · this wk</div>
                    <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.teal, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>You: 38.2 km</div>
                  </div>
                </div>
                <div style={{ marginTop: 10, height: 6, background: PACE.bg, borderRadius: 3, position: 'relative' }}>
                  <div style={{ height: '100%', width: '76%', background: PACE.orange, borderRadius: 3 }} />
                  <div style={{ position: 'absolute', right: '24%', top: -2, width: 2, height: 10, background: PACE.yellow }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  <span>1,820 / 2,400 km</span>
                  <span>4 days left</span>
                </div>
              </>
            )}
            {mode === 'region' && (
              <>
                <PChip kind="violet" size="sm">NRW · Bundesland #3</PChip>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginTop: 6 }}>
                  <Jersey size={56} color={PACE.violet}>14.8k</Jersey>
                  <div style={{ paddingBottom: 6 }}>
                    <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Region km · this wk</div>
                    <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.text, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>Cells/km: 1.84 (#2)</div>
                  </div>
                </div>
                <div style={{ marginTop: 10, display: 'flex', gap: 4 }}>
                  {[{n:'BY',v:0.92},{n:'BW',v:0.84},{n:'NRW',v:0.78,me:true},{n:'BE',v:0.62},{n:'HE',v:0.55}].map(r => (
                    <div key={r.n} style={{ flex: 1, textAlign: 'center' }}>
                      <div style={{ height: 30, background: PACE.bg, borderRadius: 3, position: 'relative', overflow: 'hidden' }}>
                        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: `${r.v * 100}%`, background: r.me ? PACE.orange : PACE.violet }} />
                      </div>
                      <div style={{ fontFamily: PACE.mono, fontSize: 8.5, color: r.me ? PACE.orange : PACE.textDim, letterSpacing: '0.06em', marginTop: 3, fontWeight: r.me ? 800 : 500 }}>{r.n}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Activity type */}
        <div style={{ padding: '12px 16px 0' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <PaceActTile icon="loop" label="Loop"       sub="Capture turf" active />
            <PaceActTile icon="back" label="Out & back" sub="Streak + km" />
            <PaceActTile icon="free" label="Free"       sub="Just run" />
          </div>
        </div>

        {/* Compact CTA + secondary touch-capture pill */}
        <div style={{ padding: '12px 16px 4px' }}>
          <button style={{
            width: '100%', padding: '15px 18px', border: 'none', borderRadius: 12,
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 16,
            letterSpacing: '-0.01em', textTransform: 'uppercase',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            boxShadow: `0 8px 22px rgba(255,107,26,0.30)`,
          }}>
            <span>Start the run</span>
            <span style={{ fontFamily: PACE.display, fontStyle: 'italic', fontSize: 20 }}>→</span>
          </button>
          <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <PChip kind="ghost" size="sm">👟 Touch-capture · walk through cells</PChip>
            <PChip kind="ghost" size="sm">+ Group</PChip>
          </div>
        </div>

        {/* Under attack */}
        <div style={{ margin: '10px 16px 0', padding: '11px 14px', borderRadius: 12,
          background: 'rgba(255,62,165,0.10)', border: `1px solid rgba(255,62,165,0.35)`,
          display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar initials="K" color={PACE.pink} size={28} dark />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 13.5 }}>
              <span style={{ color: PACE.pink }}>Kai</span> took 4 blocks
            </div>
            <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>2h ago · Cedar Park</div>
          </div>
          <PChip kind="pink" size="sm">Defend →</PChip>
        </div>

        <div style={{ flex: 1 }} />
        <PaceTabBar active="home" />
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Touch-Capture Live (Walk mode)
// ─────────────────────────────────────────────────────────────
function PaceLiveTouch() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Map */}
        <div style={{ position: 'absolute', inset: 0 }}>
          <HexMap width={360} height={780} r={36} pointy palette={PACE_OWNERS}
            ownership={makeOwnership({ centerCol: 4, centerRow: 5, claimRadius: 1 })}
            bg={PACE.bg} showStreets={true} glowKey="you" />
          <svg width="360" height="780" viewBox="0 0 360 780" style={{ position: 'absolute', inset: 0 }}>
            <defs><filter id="touchglow"><feGaussianBlur stdDeviation="6"/></filter></defs>
            {/* current hex being dwelled */}
            <polygon points={pointyHex(180, 380, 38)} fill="rgba(255,107,26,0.25)" stroke={PACE.orange} strokeWidth="3" filter="url(#touchglow)">
              <animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite"/>
            </polygon>
            {/* walked path */}
            <path d="M 90 540 L 130 480 L 160 430 L 180 380" stroke={PACE.orange} strokeWidth="3" fill="none" strokeDasharray="6 5" strokeLinecap="round" />
            <circle cx="180" cy="380" r="9" fill="#fff" />
            <circle cx="180" cy="380" r="7" fill={PACE.orange} />
          </svg>
        </div>

        {/* Top chip */}
        <div style={{ position: 'absolute', top: 18, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6, zIndex: 5 }}>
          <PChip kind="orange">👟 Walk mode</PChip>
          <PChip>0.5× score</PChip>
          <PChip kind="ghost">±3m</PChip>
        </div>

        <div style={{ flex: 1 }} />

        {/* Dwell card */}
        <div style={{ position: 'relative', zIndex: 5, margin: '0 14px 14px', padding: '16px 18px', borderRadius: 18,
          background: 'rgba(11,13,18,0.86)', backdropFilter: 'blur(24px)',
          border: `1px solid ${PACE.borderHi}` }}>
          {/* Big dwell timer */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <svg width="62" height="62" viewBox="0 0 62 62">
              <circle cx="31" cy="31" r="27" fill="none" stroke={PACE.surface2} strokeWidth="4" />
              <circle cx="31" cy="31" r="27" fill="none" stroke={PACE.orange} strokeWidth="4"
                strokeDasharray={2 * Math.PI * 27} strokeDashoffset={2 * Math.PI * 27 * 0.40}
                transform="rotate(-90 31 31)" strokeLinecap="round" />
            </svg>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Dwell on cell</div>
              <Jersey size={32} color={PACE.text}>18s</Jersey>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: 1 }}>30s to claim — keep walking</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, marginTop: 12, background: PACE.border, borderRadius: 10, overflow: 'hidden', border: `1px solid ${PACE.border}` }}>
            {[['0.42','km'],['12','dwelled'],['+6','captured']].map(([v, l]) => (
              <div key={l} style={{ background: PACE.surface, padding: '9px 10px 7px' }}>
                <Jersey size={16} color={PACE.text}>{v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.04)', fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            ℹ 6h protection · 6h cooldown to re-claim your own
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <button style={{ flex: 1, background: PACE.surface, border: `1px solid ${PACE.border}`, color: PACE.text, padding: '12px 0', borderRadius: 10, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Switch to loop</button>
            <button style={{ flex: 1.2, background: 'rgba(255,77,77,0.14)', border: `1px solid rgba(255,77,77,0.45)`, color: '#FF7A7A', padding: '12px 0', borderRadius: 10, fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 800, fontSize: 13, letterSpacing: '0.02em', textTransform: 'uppercase' }}>End walk</button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Challenges screen — user-created + team challenge
// ─────────────────────────────────────────────────────────────
function PaceChallenges() {
  const chs = [
    {
      title: 'May 200K club',     creator: 'Nora',  metric: 'Distance · 200 km',
      window: 'May 1 — 31', joined: 8, prog: 78, you: 156, target: 200, leader: true, c: PACE.orange,
    },
    {
      title: 'Tempo Tuesdays',    creator: 'You',   metric: 'Activities · 4',
      window: 'May 6 — 27',  joined: 4, prog: 50, you: 2, target: 4, c: PACE.violet,
    },
    {
      title: 'Cedar Park king',   creator: 'Kai',   metric: 'Captures · 100',
      window: 'May 15 — 22', joined: 12, prog: 24, you: 24, target: 100, c: PACE.pink,
    },
  ];
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 22px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>3 active</div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em', marginTop: 2 }}>Challenges</div>
          </div>
          <PChip kind="orange" size="sm">+ New</PChip>
        </div>

        {/* Team challenge banner */}
        <div style={{ margin: '6px 16px 0', padding: '16px 18px', borderRadius: 16, background: PACE.surface, border: `1px solid ${PACE.border}`, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', right: -50, top: -50, width: 180, height: 180, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,107,26,0.22), transparent 70%)' }} />
          <div style={{ position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <PChip kind="orange" size="sm">🎽 Team challenge</PChip>
              <PChip kind="ghost" size="sm">Wk 22</PChip>
            </div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 22, marginTop: 8, letterSpacing: '-0.025em' }}>
              Orange vs the world
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
              <Jersey size={32} color={PACE.orange}>1,820</Jersey>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>/ 2,400 km · 4 days left</div>
            </div>
            <div style={{ marginTop: 10, height: 6, background: PACE.bg, borderRadius: 3 }}>
              <div style={{ height: '100%', width: '76%', background: PACE.orange, borderRadius: 3 }} />
            </div>
          </div>
        </div>

        <div style={{ padding: '14px 22px 6px', fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>User challenges</div>

        <div style={{ flex: 1, overflow: 'auto', padding: '0 16px' }}>
          {chs.map(c => (
            <div key={c.title} style={{
              padding: '12px 14px', borderRadius: 12, marginBottom: 8,
              background: PACE.surface, border: `1px solid ${c.leader ? 'rgba(255,217,61,0.4)' : PACE.border}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>{c.title}</span>
                {c.leader && <PChip kind="yellow" size="sm">#1</PChip>}
              </div>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 2 }}>
                By {c.creator} · {c.metric} · {c.joined} joined
              </div>
              <div style={{ marginTop: 8, display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <Jersey size={16} color={c.c}>{c.you}</Jersey>
                <span style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>/ {c.target}</span>
                <div style={{ flex: 1 }} />
                <span style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{c.window}</span>
              </div>
              <div style={{ marginTop: 6, height: 4, background: 'rgba(255,255,255,0.05)', borderRadius: 2 }}>
                <div style={{ height: '100%', width: `${c.prog}%`, background: c.c, borderRadius: 2 }} />
              </div>
            </div>
          ))}
        </div>

        <PaceTabBar active="board" />
      </div>
    </AndroidDevice>
  );
}

Object.assign(window, { PaceTeamPicker, PaceInbox, PaceHomeV2, PaceLiveTouch, PaceChallenges });
