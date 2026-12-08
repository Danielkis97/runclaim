// paceline-app.jsx — main app screens for PACELINE: Home, Live, PostRun (loop + open), Map, Profile, Settings

// ─────────────────────────────────────────────────────────────
// Home dashboard
// ─────────────────────────────────────────────────────────────
function PaceHome() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
        {/* header */}
        <div style={{ padding: '18px 18px 4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar initials="KS" color={PACE.orange} size={36} dark />
            <div>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Good morning</div>
              <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 18 }}>Kira S.</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <PIcoBtn>⚐</PIcoBtn>
            <PIcoBtn>≡</PIcoBtn>
          </div>
        </div>

        {/* Hero stat card */}
        <div style={{ margin: '12px 16px 0', borderRadius: 18, background: PACE.surface,
          border: `1px solid ${PACE.border}`, padding: '18px 18px 16px', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', right: -50, top: -40, width: 200, height: 200, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,107,26,0.22), transparent 70%)' }} />
          <div style={{ position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <PChip kind="orange" size="sm">Turf held</PChip>
              <PChip kind="ghost" size="sm">Live</PChip>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginTop: 8 }}>
              <Jersey size={84} color={PACE.orange}>248</Jersey>
              <div style={{ paddingBottom: 10 }}>
                <div style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Blocks</div>
                <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14, color: PACE.text, marginTop: 2 }}>2.1 km²</div>
              </div>
              <div style={{ flex: 1 }} />
              <div style={{ textAlign: 'right', paddingBottom: 8 }}>
                <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 24, color: PACE.teal }}>+18</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase' }}>24h gain</div>
              </div>
            </div>

            <div style={{ marginTop: 12, padding: '10px 12px', background: PACE.bg, borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 16 }}>🔥</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>6-day streak</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Don't break the line</div>
              </div>
              <PChip kind="teal" size="sm">Active</PChip>
            </div>
          </div>
        </div>

        {/* Activity type picker */}
        <div style={{ padding: '14px 16px 0' }}>
          <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 8 }}>Today's run</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <PaceActTile icon="loop" label="Loop"       sub="Capture turf" active />
            <PaceActTile icon="back" label="Out & back" sub="Streak + km" />
            <PaceActTile icon="free" label="Free"       sub="Just run" />
          </div>
        </div>

        {/* Start button + meta */}
        <div style={{ padding: '14px 16px 8px' }}>
          <button style={{
            width: '100%', padding: '17px 22px', border: 'none', borderRadius: 14,
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 18,
            letterSpacing: '-0.01em', textTransform: 'uppercase',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            boxShadow: `0 8px 22px rgba(255,107,26,0.30)`,
          }}>
            <span>Start the run</span>
            <span style={{ fontFamily: PACE.display, fontStyle: 'italic', fontSize: 22 }}>→</span>
          </button>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginTop: 8, fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            <span>High-acc GPS</span><span>·</span><span>12h decay</span>
          </div>
        </div>

        {/* Under attack alert */}
        <div style={{ margin: '6px 16px 0', padding: '12px 14px', borderRadius: 14,
          background: 'rgba(255,62,165,0.10)', border: `1px solid rgba(255,62,165,0.35)`,
          display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar initials="K" color={PACE.pink} size={32} dark />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>
              <span style={{ color: PACE.pink }}>Kai</span> took 4 of your blocks
            </div>
            <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>2 hours ago · Cedar Park</div>
          </div>
          <PChip kind="pink" size="sm">Defend →</PChip>
        </div>

        {/* Recent activities */}
        <div style={{ padding: '14px 20px 0', flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
            <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 16 }}>Recent runs</div>
            <span style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase' }}>See all →</span>
          </div>
          {[
            { name: 'Morning loop',    type: 'loop', when: 'Today · 7:14a',  km: '5.2', cells: 38 },
            { name: 'Riverside 8k',    type: 'back', when: 'Yesterday',      km: '8.7', cells: 0  },
          ].map((a, i) => (
            <div key={a.name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i === 0 ? 'none' : `1px solid ${PACE.border}` }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: PACE.surface, border: `1px solid ${PACE.border}`, color: PACE.orange, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {a.type === 'loop' ? <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="2"/></svg> :
                 <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3 7 H 17 M3 13 H 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{a.name}</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{a.when} · {a.km} km</div>
              </div>
              {a.cells > 0
                ? <Jersey size={22} color={PACE.orange}>+{a.cells}</Jersey>
                : <PChip kind="ghost" size="sm">Streak +1</PChip>}
            </div>
          ))}
        </div>

        <PaceTabBar active="home" />
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Live activity — adapts to activity type
// ─────────────────────────────────────────────────────────────
function PaceLive({ type = 'loop' }) {
  const isLoop = type === 'loop';
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Map */}
        <div style={{ position: 'absolute', inset: 0 }}>
          <HexMap width={360} height={780} r={30} pointy palette={PACE_OWNERS}
            ownership={makeOwnership({ centerCol: 5, centerRow: 5, claimRadius: isLoop ? 1.5 : 0 })}
            bg={PACE.bg} showStreets={true} glowKey="you" />
          <svg width="360" height="780" viewBox="0 0 360 780" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <defs>
              <filter id="pglow"><feGaussianBlur stdDeviation="4" /></filter>
            </defs>
            <path d={isLoop
              ? "M 70 460 Q 110 350 200 330 Q 280 320 300 240"
              : "M 70 460 L 200 380 L 300 240"}
              fill="none" stroke={PACE.orange} strokeWidth="14" opacity="0.35" filter="url(#pglow)" strokeLinecap="round" />
            <path d={isLoop
              ? "M 70 460 Q 110 350 200 330 Q 280 320 300 240"
              : "M 70 460 L 200 380 L 300 240"}
              fill="none" stroke={PACE.orange} strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="300" cy="240" r="11" fill="#fff" />
            <circle cx="300" cy="240" r="9"  fill={PACE.orange} />
            <circle cx="300" cy="240" r="22" fill="none" stroke={PACE.orange} strokeWidth="1.5">
              <animate attributeName="r" values="11;34;11" dur="2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.95;0;0.95" dur="2s" repeatCount="indefinite" />
            </circle>
          </svg>
        </div>

        {/* Top chips */}
        <div style={{ position: 'absolute', top: 18, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6, zIndex: 5 }}>
          <PChip kind="orange">● Live</PChip>
          <PChip>{isLoop ? 'Loop' : 'Out & back'}</PChip>
          <PChip kind="ghost">±3m</PChip>
        </div>

        <div style={{ flex: 1 }} />

        {/* Bottom dashboard */}
        <div style={{ position: 'relative', zIndex: 5, margin: '0 14px 14px', borderRadius: 18,
          background: 'rgba(11,13,18,0.86)', backdropFilter: 'blur(24px)',
          border: `1px solid ${PACE.borderHi}`, padding: '18px 20px 18px',
        }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <Jersey size={66} color={PACE.text}>22:14</Jersey>
            <div style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 6 }}>Elapsed</div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, gap: 8 }}>
            {[['3.42','km'],['6:31','/km'],[isLoop ? '18' : '—','cells']].map(([v, l], i) => (
              <div key={i}>
                <Jersey size={22} color={PACE.text}>{v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
              </div>
            ))}
          </div>

          {isLoop ? (
            <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 12, background: 'rgba(255,107,26,0.10)', border: `1px solid rgba(255,107,26,0.35)`, display: 'flex', alignItems: 'center', gap: 12 }}>
              <svg width="42" height="42" viewBox="0 0 42 42">
                <circle cx="21" cy="21" r="17" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="3.5" />
                <circle cx="21" cy="21" r="17" fill="none" stroke={PACE.orange} strokeWidth="3.5"
                  strokeDasharray={2 * Math.PI * 17} strokeDashoffset={2 * Math.PI * 17 * 0.32}
                  transform="rotate(-90 21 21)" strokeLinecap="round" />
              </svg>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>Closing loop · 68%</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>270m to start</div>
              </div>
              <Jersey size={22} color={PACE.orange}>+18</Jersey>
            </div>
          ) : (
            <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 12, background: PACE.surface, border: `1px solid ${PACE.border}`, display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 42, height: 42, borderRadius: 10, background: PACE.surface2, display: 'flex', alignItems: 'center', justifyContent: 'center', color: PACE.teal, fontSize: 18 }}>🔥</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>Streak holds · day 7</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Open route · no capture</div>
              </div>
              <PChip kind="teal" size="sm">+1 day</PChip>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <button style={{ flex: 1, background: PACE.surface, border: `1px solid ${PACE.border}`, color: PACE.text, padding: '13px 0', borderRadius: 12, fontFamily: PACE.display, fontWeight: 700, fontStyle: 'italic', letterSpacing: '0.02em', textTransform: 'uppercase' }}>Pause</button>
            <button style={{ flex: 1.2, background: 'rgba(255,77,77,0.14)', border: `1px solid rgba(255,77,77,0.45)`, color: '#FF7A7A', padding: '13px 0', borderRadius: 12, fontFamily: PACE.display, fontWeight: 800, fontStyle: 'italic', letterSpacing: '0.02em', textTransform: 'uppercase' }}>Hold to stop</button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

Object.assign(window, { PaceHome, PaceLive });
