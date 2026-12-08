// paceline-postmap.jsx — PostRun (loop + open variants), Map, Profile, Settings

// ─────────────────────────────────────────────────────────────
// Post-run · Loop closed (turf captured)
// ─────────────────────────────────────────────────────────────
function PacePostRunLoop() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Map */}
        <div style={{ height: 320, position: 'relative', overflow: 'hidden' }}>
          <HexMap width={360} height={320} r={22} pointy palette={PACE_OWNERS}
            ownership={(col, row) => {
              if (col >= 3 && col <= 9 && row >= 3 && row <= 7 && Math.hypot(col - 6, row - 5) < 3.2) return 'you';
              return 'neutral';
            }}
            bg={PACE.bg} showStreets={true} glowKey="you" />
          <svg width="360" height="320" viewBox="0 0 360 320" style={{ position: 'absolute', inset: 0 }}>
            <defs><filter id="ppglow"><feGaussianBlur stdDeviation="6"/></filter></defs>
            <path d="M 90 195 Q 75 110 165 80 Q 260 60 295 150 Q 305 240 215 255 Q 130 270 90 195 Z"
              fill="rgba(255,107,26,0.10)" stroke={PACE.orange} strokeWidth="20" opacity="0.35" filter="url(#ppglow)" />
            <path d="M 90 195 Q 75 110 165 80 Q 260 60 295 150 Q 305 240 215 255 Q 130 270 90 195 Z"
              fill="none" stroke={PACE.orange} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="90" cy="195" r="6" fill="#fff" />
            <circle cx="90" cy="195" r="4" fill={PACE.orange} />
          </svg>
          <div style={{ position: 'absolute', top: 16, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6 }}>
            <PChip kind="orange">● Loop closed</PChip>
            <PChip kind="teal">Verified 0.97</PChip>
          </div>
        </div>

        {/* Reveal panel */}
        <div style={{ flex: 1, padding: '14px 20px 20px', position: 'relative', display: 'flex', flexDirection: 'column' }}>
          <div style={{ position: 'absolute', top: -32, left: 20, padding: '6px 10px', borderRadius: 8,
            background: PACE.bg, border: `1px solid ${PACE.border}`, fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Morning loop · 33:18
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PChip kind="orange" size="sm">Turf captured</PChip>
            <PChip kind="ghost" size="sm">+1,840 pts</PChip>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 8, lineHeight: 0.9 }}>
            <Jersey size={104} color={PACE.orange}>+42</Jersey>
            <div>
              <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 800, fontSize: 24 }}>BLOCKS</div>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>
                38 new · 4 from <span style={{ color: PACE.pink, fontWeight: 700 }}>Kai</span>
              </div>
            </div>
          </div>

          {/* Scoreboard stat grid */}
          <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, background: PACE.border, border: `1px solid ${PACE.border}`, borderRadius: 10, overflow: 'hidden' }}>
            {[
              ['5.24', 'KM'],
              ['33:18','TIME'],
              ['6:21', '/KM'],
              ['0.21', 'KM²'],
            ].map(([v, l]) => (
              <div key={l} style={{ background: PACE.surface, padding: '10px 10px 8px' }}>
                <Jersey size={18} color={PACE.text}>{v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.08em', marginTop: 4 }}>{l}</div>
              </div>
            ))}
          </div>

          {/* Rival impact */}
          <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 12, background: PACE.surface, border: `1px solid ${PACE.border}`, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex' }}>
              {[['K','#FF3EA5'],['N','#3DD68C'],['L','#FFD93D']].map(([i, c], idx) => (
                <div key={i} style={{ marginLeft: idx === 0 ? 0 : -8, border: `2px solid ${PACE.surface}`, borderRadius: '50%' }}>
                  <Avatar initials={i} color={c} size={26} dark />
                </div>
              ))}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>3 rivals lost ground</div>
              <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>You moved up the line</div>
            </div>
            <Jersey size={20} color={PACE.yellow}>#3</Jersey>
            <span style={{ color: PACE.teal, fontSize: 14 }}>↑</span>
          </div>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button style={{ padding: '14px 16px', borderRadius: 12, border: `1px solid ${PACE.border}`, background: PACE.surface, color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Share</button>
            <button style={{ flex: 1, padding: '14px 0', borderRadius: 12, border: 'none', background: PACE.orange, color: '#0B0D12', fontFamily: PACE.display, fontWeight: 900, fontSize: 14, fontStyle: 'italic', letterSpacing: '0.02em', textTransform: 'uppercase', boxShadow: `0 6px 18px rgba(255,107,26,0.30)` }}>See on map →</button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Post-run · Open route (no loop, distance + streak only)
// ─────────────────────────────────────────────────────────────
function PacePostRunOpen() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Map */}
        <div style={{ height: 280, position: 'relative', overflow: 'hidden' }}>
          <HexMap width={360} height={280} r={22} pointy palette={PACE_OWNERS}
            ownership={makeOwnership({ centerCol: 4, centerRow: 4, claimRadius: 2.5 })}
            bg={PACE.bg} showStreets={true} glowKey="you" />
          <svg width="360" height="280" viewBox="0 0 360 280" style={{ position: 'absolute', inset: 0 }}>
            <defs><filter id="popglow"><feGaussianBlur stdDeviation="5"/></filter></defs>
            <path d="M 50 220 Q 110 180 175 150 Q 240 110 320 60"
              fill="none" stroke={PACE.teal} strokeWidth="16" opacity="0.30" filter="url(#popglow)" />
            <path d="M 50 220 Q 110 180 175 150 Q 240 110 320 60"
              fill="none" stroke={PACE.teal} strokeWidth="4" strokeLinecap="round" />
            <circle cx="50" cy="220" r="6" fill="#fff" />
            <circle cx="50" cy="220" r="4" fill={PACE.teal} />
            <circle cx="320" cy="60" r="6" fill="#fff" />
            <circle cx="320" cy="60" r="4" fill={PACE.teal} />
          </svg>
          <div style={{ position: 'absolute', top: 16, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6 }}>
            <PChip kind="teal">● Open run logged</PChip>
            <PChip kind="ghost">No loop</PChip>
          </div>
        </div>

        {/* Reveal panel */}
        <div style={{ flex: 1, padding: '14px 20px 20px', position: 'relative', display: 'flex', flexDirection: 'column' }}>
          <div style={{ position: 'absolute', top: -32, left: 20, padding: '6px 10px', borderRadius: 8,
            background: PACE.bg, border: `1px solid ${PACE.border}`, fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Riverside · 41:02
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PChip kind="teal" size="sm">Streak +1</PChip>
            <PChip kind="ghost" size="sm">+520 pts</PChip>
          </div>

          {/* Two big numerals side-by-side */}
          <div style={{ display: 'flex', gap: 14, marginTop: 8, alignItems: 'baseline' }}>
            <div>
              <Jersey size={84} color={PACE.text}>8.72</Jersey>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: 2 }}>Kilometres</div>
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ textAlign: 'right', paddingBottom: 6 }}>
              <Jersey size={36} color={PACE.teal}>🔥7</Jersey>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: 2 }}>Day streak</div>
            </div>
          </div>

          {/* Scoreboard stats */}
          <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, background: PACE.border, border: `1px solid ${PACE.border}`, borderRadius: 10, overflow: 'hidden' }}>
            {[
              ['41:02','TIME'],
              ['4:42', '/KM'],
              ['+520', 'PTS'],
              ['+1',   'STREAK'],
            ].map(([v, l]) => (
              <div key={l} style={{ background: PACE.surface, padding: '10px 10px 8px' }}>
                <Jersey size={18} color={PACE.text}>{v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.08em', marginTop: 4 }}>{l}</div>
              </div>
            ))}
          </div>

          {/* No-claim notice */}
          <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 12, background: PACE.surface, border: `1px dashed ${PACE.borderHi}`, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: PACE.surface2, display: 'flex', alignItems: 'center', justifyContent: 'center', color: PACE.textDim, fontSize: 18 }}>⌖</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>Open route — no turf captured</div>
              <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Close a loop next time to claim blocks</div>
            </div>
          </div>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button style={{ padding: '14px 16px', borderRadius: 12, border: `1px solid ${PACE.border}`, background: PACE.surface, color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Share</button>
            <button style={{ flex: 1, padding: '14px 0', borderRadius: 12, border: 'none', background: PACE.orange, color: '#0B0D12', fontFamily: PACE.display, fontWeight: 900, fontSize: 14, fontStyle: 'italic', letterSpacing: '0.02em', textTransform: 'uppercase', boxShadow: `0 6px 18px rgba(255,107,26,0.30)` }}>Plan a loop →</button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Territory map
// ─────────────────────────────────────────────────────────────
function PaceMap() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          <HexMap width={360} height={780} r={28} pointy palette={PACE_OWNERS}
            ownership={makeOwnership({ centerCol: 5, centerRow: 7, claimRadius: 2.4 })}
            bg={PACE.bg} showStreets={true} glowKey="you" />
        </div>

        <div style={{ position: 'absolute', top: 16, left: 14, right: 14, display: 'flex', alignItems: 'center', gap: 10, zIndex: 5 }}>
          <div style={{
            flex: 1, padding: '10px 14px', borderRadius: 10,
            background: 'rgba(11,13,18,0.7)', backdropFilter: 'blur(20px)',
            border: `1px solid ${PACE.borderHi}`, display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <span style={{ color: PACE.textDim }}>⌖</span>
            <span style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>Brooklyn — North</span>
          </div>
          <PIcoBtn>⌕</PIcoBtn>
        </div>

        <div style={{ position: 'absolute', top: 70, left: 14, right: 14, display: 'flex', gap: 6, zIndex: 5 }}>
          <PChip kind="orange">Yours</PChip>
          <PChip kind="ghost">Rivals</PChip>
          <PChip kind="ghost">Contested</PChip>
          <PChip kind="ghost">Decay</PChip>
        </div>

        {/* Avatar marker + tooltip */}
        <div style={{ position: 'absolute', left: 165, top: 360, zIndex: 6 }}>
          <div style={{ position: 'relative' }}>
            <Avatar initials="K" color={PACE.pink} size={32} dark />
            <div style={{ position: 'absolute', top: -2, right: -2, width: 14, height: 14, background: PACE.bg, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: PACE.mono, fontSize: 8, fontWeight: 700, color: PACE.yellow }}>1</div>
          </div>
          <div style={{
            position: 'absolute', left: 40, top: -8,
            background: 'rgba(11,13,18,0.85)', backdropFilter: 'blur(20px)',
            border: `1px solid ${PACE.borderHi}`, borderRadius: 12,
            padding: '10px 14px', minWidth: 175,
          }}>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Holder</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 2 }}>
              <span style={{ fontFamily: PACE.display, fontWeight: 800, fontSize: 16 }}>Kai</span>
              <span style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.pink }}>#1</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <span>Held 41h</span><span>Decay 32%</span>
            </div>
          </div>
        </div>

        {/* Cell detail */}
        <div style={{
          position: 'absolute', bottom: 80, left: 14, right: 14, zIndex: 5,
          background: 'rgba(11,13,18,0.78)', backdropFilter: 'blur(28px)',
          border: `1px solid ${PACE.borderHi}`, borderRadius: 14, padding: '14px 16px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Block · 8a2a1072b59ffff</div>
            <PChip kind="orange" size="sm">Yours</PChip>
          </div>
          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 24, marginTop: 4, letterSpacing: '-0.02em' }}>Held 19h 42m</div>
          <div style={{ display: 'flex', gap: 14, marginTop: 6, fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            <span><span style={{ color: PACE.text, fontWeight: 700 }}>+82</span> Pts/12h</span>
            <span><span style={{ color: PACE.text, fontWeight: 700 }}>0.91</span> Decay</span>
            <span><span style={{ color: PACE.pink, fontWeight: 700 }}>4</span> Contesting</span>
          </div>
        </div>

        <PaceTabBar active="map" />
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Profile + leaderboard
// ─────────────────────────────────────────────────────────────
function PaceProfile() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
        {/* Header card */}
        <div style={{ padding: '18px 22px 18px', borderBottom: `1px solid ${PACE.border}`, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', right: -80, top: -80, width: 240, height: 240, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,107,26,0.20), transparent 70%)' }} />
          <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Profile</span>
            <PChip kind="ghost" size="sm">Edit</PChip>
          </div>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14, marginTop: 12 }}>
            <Avatar initials="KS" color={PACE.orange} size={68} dark />
            <div>
              <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em' }}>Kira S.</div>
              <div style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>@kira · Brooklyn-N · 🔥6</div>
            </div>
          </div>

          {/* 3 jersey tiles */}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <ProfTile v="248"   l="Blocks held"  c={PACE.orange} />
            <ProfTile v="11.9k" l="Pts · 7d"     c={PACE.text} />
            <ProfTile v="#3"    l="Weekly"       c={PACE.yellow} />
          </div>
        </div>

        {/* Spark */}
        <div style={{ padding: '14px 22px 8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 16 }}>Holding · 14 days</div>
            <PChip kind="teal" size="sm">+34%</PChip>
          </div>
          <div style={{ marginTop: 6 }}>
            <Sparkline values={[60, 70, 82, 76, 95, 110, 130, 122, 145, 178, 190, 205, 220, 248]} width={316} height={50} color={PACE.orange} fill="rgba(255,107,26,0.14)" />
          </div>
        </div>

        {/* Leaderboard */}
        <div style={{ padding: '6px 22px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 16 }}>The paceline · daily</div>
            <span style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Weekly →</span>
          </div>
          {[
            { rank: 1, name: 'Kai',       pts: 14820, change: '+12', initials: 'K',  color: PACE.pink },
            { rank: 2, name: 'Nora',      pts: 12480, change: '+4',  initials: 'N',  color: PACE.violet },
            { rank: 3, name: 'You',       pts: 11960, change: '+18', initials: 'KS', color: PACE.orange, you: true },
            { rank: 4, name: 'Leo',       pts: 10210, change: '-2',  initials: 'L',  color: PACE.yellow },
          ].map(l => (
            <div key={l.rank} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px',
              borderRadius: 10, marginBottom: 5,
              background: l.you ? 'rgba(255,107,26,0.10)' : 'transparent',
              border: l.you ? `1px solid rgba(255,107,26,0.4)` : `1px solid transparent`,
            }}>
              <Jersey size={16} color={l.you ? PACE.orange : PACE.textDim}>{String(l.rank).padStart(2,'0')}</Jersey>
              <Avatar initials={l.initials} color={l.color} size={26} dark />
              <div style={{ flex: 1, fontSize: 13.5, fontWeight: l.you ? 700 : 500 }}>{l.name}</div>
              <Jersey size={14} color={PACE.text}>{l.pts.toLocaleString()}</Jersey>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, fontWeight: 700, color: l.change.startsWith('+') ? PACE.teal : PACE.danger, width: 30, textAlign: 'right' }}>{l.change}</div>
            </div>
          ))}
        </div>

        <div style={{ flex: 1 }} />
        <PaceTabBar active="me" />
      </div>
    </AndroidDevice>
  );
}
function ProfTile({ v, l, c }) {
  return (
    <div style={{ flex: 1, padding: '10px 12px', borderRadius: 10, background: PACE.surface, border: `1px solid ${PACE.border}` }}>
      <Jersey size={22} color={c}>{v}</Jersey>
      <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Settings
// ─────────────────────────────────────────────────────────────
function PaceSettings() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
        <div style={{ padding: '20px 22px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 32, letterSpacing: '-0.03em' }}>Settings</div>
          <PChip kind="ghost" size="sm">Done</PChip>
        </div>

        <PSection title="Tracking profile">
          <div style={{ display: 'flex', gap: 8 }}>
            {[
              ['Battery',  'Saver',    false],
              ['Balanced', 'Default',  false],
              ['High',     'Accuracy', true],
            ].map(([t, sub, on]) => (
              <div key={t} style={{
                flex: 1, padding: '10px 8px', borderRadius: 10, textAlign: 'center',
                background: on ? PACE.orange : PACE.surface,
                border: `1px solid ${on ? 'transparent' : PACE.border}`,
                color: on ? '#0B0D12' : PACE.text,
              }}>
                <div style={{ fontFamily: PACE.display, fontWeight: 800, fontSize: 14, fontStyle: 'italic', letterSpacing: '-0.01em' }}>{t}</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, opacity: on ? 0.7 : 0.6, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{sub}</div>
              </div>
            ))}
          </div>
        </PSection>

        <PSection title="Privacy zones · 2 active">
          {[
            ['Home', '120m radius', '40.732, -73.997', PACE.orange],
            ['Work', '85m radius',  '40.756, -73.985', PACE.violet],
          ].map(([n, r, c, color]) => (
            <div key={n} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '12px 14px', borderRadius: 12, marginBottom: 8,
              background: PACE.surface, border: `1px solid ${PACE.border}`,
            }}>
              <div style={{ width: 36, height: 36, borderRadius: 9, background: `${color}26`, border: `1px solid ${color}66`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ width: 10, height: 10, background: color, borderRadius: '50%' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14.5 }}>{n}</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{r} · {c}</div>
              </div>
              <div style={{ width: 36, height: 22, borderRadius: 11, background: PACE.orange, position: 'relative' }}>
                <div style={{ position: 'absolute', top: 2, right: 2, width: 18, height: 18, background: '#0B0D12', borderRadius: '50%' }} />
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, border: `1.5px dashed ${PACE.borderHi}`, borderRadius: 12, color: PACE.textDim, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            <span style={{ color: PACE.orange, fontSize: 14 }}>+</span> Add zone
          </div>
        </PSection>

        <PSection title="Account">
          <div style={{ background: PACE.surface, border: `1px solid ${PACE.border}`, borderRadius: 12 }}>
            {[
              ['Profile',           'kira@paceline.run'],
              ['Change password',   ''],
              ['Diagnostics',       'BETA'],
              ['Sign out',          ''],
            ].map(([l, r], i) => (
              <div key={l} style={{
                display: 'flex', alignItems: 'center', padding: '13px 16px',
                borderTop: i === 0 ? 'none' : `1px solid ${PACE.border}`,
              }}>
                <div style={{ flex: 1, fontFamily: PACE.display, fontWeight: 600, fontSize: 14.5 }}>{l}</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{r}</div>
                <span style={{ color: PACE.textFaint, marginLeft: 8 }}>→</span>
              </div>
            ))}
          </div>
        </PSection>

        <div style={{ padding: '20px 22px 30px', fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Paceline v0.12.0 · API up · last sync 6s
        </div>
      </div>
    </AndroidDevice>
  );
}
function PSection({ title, children }) {
  return (
    <div style={{ padding: '18px 22px 0' }}>
      <div style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10 }}>{title}</div>
      {children}
    </div>
  );
}

Object.assign(window, {
  PacePostRunLoop, PacePostRunOpen, PaceMap, PaceProfile, PaceSettings,
  ProfTile, PSection,
});
