// paceline-fun.jsx — animated set-piece screens: Achievement Unlock moment + cinematic Year-in-Review

// ─────────────────────────────────────────────────────────────
// Achievement Unlock — full-bleed reveal moment
// ─────────────────────────────────────────────────────────────
function PaceAchievementUnlock() {
  const [burstKey, setBurstKey] = React.useState(0);
  // re-burst on remount
  React.useEffect(() => { setBurstKey(k => k + 1); }, []);
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Backdrop atmosphere */}
        <div style={{ position: 'absolute', inset: 0,
          background: `radial-gradient(circle at 50% 35%, rgba(255,107,26,0.30), transparent 60%),
                       radial-gradient(circle at 50% 70%, rgba(255,217,61,0.18), transparent 60%)` }} />
        {/* Sparkle field */}
        <Sparkles count={20} color={PACE.yellow} area={{ w: 360, h: 780 }} sizeRange={[2, 6]} />
        <Sparkles count={14} color="#FFFFFF" area={{ w: 360, h: 780 }} sizeRange={[1.5, 3]} />
        {/* Confetti burst */}
        <Confetti count={70} originX={50} originY={28} deps={[burstKey]} />

        <div style={{ position: 'relative', padding: '40px 22px 28px', display: 'flex', flexDirection: 'column', height: '100%', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <PChip kind="ghost" size="sm">Achievement</PChip>
            <span style={{ color: PACE.textDim, fontSize: 18 }}>✕</span>
          </div>

          <div style={{ flex: 1 }} />

          {/* Hex badge with pulse rings */}
          <div style={{ position: 'relative', alignSelf: 'center', width: 180, height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <PulseRing size={170} color={PACE.orange} durationSec={1.8} style={{ left: 5, top: 5 }} />
            <svg width="160" height="160" viewBox="0 0 160 160">
              <defs>
                <linearGradient id="badgeGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={PACE.yellow} />
                  <stop offset="100%" stopColor={PACE.orange} />
                </linearGradient>
              </defs>
              <polygon points={pointyHex(80, 80, 72)} fill="url(#badgeGrad)" stroke={PACE.yellow} strokeWidth="2.5">
                <animate attributeName="opacity" values="0.9;1;0.9" dur="2.4s" repeatCount="indefinite" />
              </polygon>
              <polygon points={pointyHex(80, 80, 60)} fill="rgba(11,13,18,0.45)" />
              <text x="80" y="98" textAnchor="middle" fontFamily="Inter Tight" fontWeight="900" fontStyle="italic" fontSize="58"
                fill={PACE.text} letterSpacing="-3">100</text>
            </svg>
          </div>

          {/* Title block */}
          <div style={{ textAlign: 'center', marginTop: 22 }}>
            <PChip kind="yellow" size="sm">🏆 Unlocked</PChip>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 36, letterSpacing: '-0.035em', marginTop: 10, lineHeight: 1 }}>
              100km club.
            </div>
            <div style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 6 }}>
              Lifetime distance milestone
            </div>
          </div>

          {/* Stat tiles */}
          <div style={{ marginTop: 20, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {[
              { v: <CounterText to={100} duration={1400} deps={[burstKey]} />, l: 'Km', c: PACE.orange },
              { v: '+250', l: 'Pts', c: PACE.yellow },
              { v: '12/28', l: 'Badges', c: PACE.text },
            ].map((s, i) => (
              <div key={i} style={{ background: 'rgba(11,13,18,0.65)', backdropFilter: 'blur(20px)', borderRadius: 10, padding: '10px 12px', border: `1px solid ${PACE.borderHi}` }}>
                <Jersey size={22} color={s.c}>{s.v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: 2 }}>{s.l}</div>
              </div>
            ))}
          </div>

          {/* Friends to brag to */}
          <div style={{ marginTop: 16, padding: '10px 14px', borderRadius: 12, background: 'rgba(11,13,18,0.6)', backdropFilter: 'blur(20px)', border: `1px solid ${PACE.borderHi}`, display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex' }}>
              {[['N',PACE.violet],['L',PACE.yellow],['S',PACE.teal]].map(([i, c], idx) => (
                <div key={i} style={{ marginLeft: idx === 0 ? 0 : -8, border: `2px solid ${PACE.bg}`, borderRadius: '50%' }}>
                  <Avatar initials={i} color={c} size={26} dark />
                </div>
              ))}
            </div>
            <div style={{ flex: 1, fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              3 friends still need it
            </div>
          </div>

          <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
            <button style={{ padding: '14px 16px', borderRadius: 12, border: `1px solid ${PACE.borderHi}`, background: 'rgba(11,13,18,0.5)', backdropFilter: 'blur(20px)', color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Share</button>
            <button onClick={() => setBurstKey(k => k + 1)} style={{ flex: 1, padding: '14px 0', borderRadius: 12, border: 'none', background: PACE.orange, color: '#0B0D12', fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 14, letterSpacing: '0.02em', textTransform: 'uppercase', boxShadow: `0 6px 18px rgba(255,107,26,0.30)`, cursor: 'pointer' }}>
              Replay 🎉
            </button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Cinematic Year-in-Review — auto-staged reveal
// ─────────────────────────────────────────────────────────────
function PaceYearInReviewCinematic() {
  const [step, setStep] = React.useState(0); // 0..4
  const restart = () => setStep(0);
  React.useEffect(() => {
    if (step >= 4) return;
    const t = setTimeout(() => setStep(s => s + 1), step === 0 ? 600 : (step === 1 ? 1400 : 900));
    return () => clearTimeout(t);
  }, [step]);

  const showYear   = step >= 1;
  const showKm     = step >= 2;
  const showCards  = step >= 3;
  const showCTA    = step >= 4;

  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* Backdrop */}
        <div style={{ position: 'absolute', inset: 0, opacity: 0.16 }}>
          <HexMap width={360} height={780} r={26} pointy palette={PACE_OWNERS}
            ownership={makeOwnership({ centerCol: 5, centerRow: 9, claimRadius: 3 })}
            bg={PACE.bg} showStreets={false} />
        </div>
        <div style={{ position: 'absolute', right: -150, top: -150, width: 380, height: 380, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,107,26,0.32), transparent 65%)' }} />
        <div style={{ position: 'absolute', left: -120, bottom: 80, width: 320, height: 320, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,217,61,0.20), transparent 65%)' }} />
        {showYear && <Sparkles count={20} color={PACE.yellow} area={{ w: 360, h: 360 }} />}
        {showKm && <Confetti count={50} originX={50} originY={42} deps={[step]} />}

        <div style={{ position: 'relative', padding: '24px 22px 20px', display: 'flex', flexDirection: 'column', height: '100%', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <PaceMark size={28} fg={PACE.orange} bg={PACE.bg} />
            <PChip kind="ghost" size="sm">2025 recap</PChip>
          </div>

          {/* Big year — phase 1 */}
          <div style={{ marginTop: 18, opacity: showYear ? 1 : 0, transform: showYear ? 'translateY(0)' : 'translateY(20px)', transition: 'all 0.7s cubic-bezier(.16,.84,.4,1)' }}>
            <PChip kind="orange" size="sm">Your year</PChip>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 120, letterSpacing: '-0.055em', lineHeight: 0.85, marginTop: 6 }}>
              <span style={{ color: PACE.orange, textShadow: showYear ? '0 0 40px rgba(255,107,26,0.6)' : 'none', transition: 'text-shadow 1s' }}>2025</span>
            </div>
          </div>

          {/* You ran — phase 2 */}
          <div style={{ marginTop: 4, opacity: showKm ? 1 : 0, transform: showKm ? 'translateY(0)' : 'translateY(20px)', transition: 'all 0.7s cubic-bezier(.16,.84,.4,1) 0.1s' }}>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 30, letterSpacing: '-0.035em', lineHeight: 1, marginTop: 4 }}>
              You ran{' '}
              <span style={{ color: PACE.orange }}>
                {showKm && <CounterText to={1180} duration={1600} deps={[step]} format={(n) => Math.round(n).toLocaleString()} />} km
              </span>
            </div>
            <div style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 4 }}>
              {showKm && (
                <>
                  <CounterText to={134} duration={1400} deps={[step]} /> runs · <CounterText to={96} duration={1400} deps={[step]} /> hours · <CounterText to={2148} duration={1600} deps={[step]} /> blocks
                </>
              )}
            </div>
          </div>

          {/* Headline cards — phase 3, staggered */}
          <div style={{ marginTop: 22, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              { l: 'Best month',  v: 'October', sub: '184 km', c: PACE.yellow },
              { l: 'Longest run', v: '32.1 km', sub: 'Oct 12',  c: PACE.orange },
              { l: 'Streak peak', v: '🔥 41',   sub: 'Days',    c: PACE.teal },
              { l: 'Team finish', v: '#1',      sub: 'Orange',  c: PACE.orange },
            ].map((h, i) => (
              <div key={h.l} style={{
                padding: '12px 14px', borderRadius: 12,
                background: 'rgba(11,13,18,0.65)', backdropFilter: 'blur(20px)', border: `1px solid ${PACE.borderHi}`,
                opacity: showCards ? 1 : 0,
                transform: showCards ? 'translateY(0) scale(1)' : 'translateY(20px) scale(0.95)',
                transition: `all 0.5s cubic-bezier(.16,.84,.4,1) ${i * 0.1}s`,
              }}>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>{h.l}</div>
                <Jersey size={22} color={h.c}>{h.v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: 2 }}>{h.sub}</div>
              </div>
            ))}
          </div>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 8, opacity: showCTA ? 1 : 0, transform: showCTA ? 'translateY(0)' : 'translateY(16px)', transition: 'all 0.5s cubic-bezier(.16,.84,.4,1)' }}>
            <button onClick={restart} style={{ padding: '14px 16px', borderRadius: 12, border: `1px solid ${PACE.borderHi}`, background: 'rgba(11,13,18,0.6)', backdropFilter: 'blur(20px)', color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', cursor: 'pointer' }}>↺ Replay</button>
            <button style={{ flex: 1, padding: '14px 0', borderRadius: 12, border: 'none', background: PACE.orange, color: '#0B0D12', fontFamily: PACE.display, fontWeight: 900, fontStyle: 'italic', fontSize: 14, letterSpacing: '0.02em', textTransform: 'uppercase', boxShadow: `0 6px 16px rgba(255,107,26,0.30)` }}>Share recap →</button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// MOTIVATION STREAK CARD — fun fitness twist
// Animated focal point: streak count up with growing fire
// ─────────────────────────────────────────────────────────────
function PaceMotivation() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* atmosphere */}
        <div style={{ position: 'absolute', width: 480, height: 480, borderRadius: '50%', left: -120, top: -100,
          background: 'radial-gradient(circle, rgba(255,107,26,0.30), transparent 65%)' }} />
        <SpeedLines color={PACE.orange} count={10} />

        <div style={{ position: 'relative', padding: '20px 22px 22px', display: 'flex', flexDirection: 'column', height: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <PChip kind="ghost" size="sm">Daily check-in</PChip>
            <PIcoBtn>✕</PIcoBtn>
          </div>

          {/* Big streak hero */}
          <div style={{ marginTop: 24, textAlign: 'center' }}>
            <div style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>You're on a roll</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 6 }}>
              <span style={{ fontSize: 64, filter: 'drop-shadow(0 0 24px rgba(255,107,26,0.7))', animation: 'pace-fire 0.7s ease-in-out infinite' }}>🔥</span>
              <Jersey size={140} color={PACE.orange}>
                <CounterText to={7} duration={1400} />
              </Jersey>
            </div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 32, letterSpacing: '-0.035em', marginTop: 2 }}>days streak.</div>
            <div style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: 4 }}>
              Best ever: 41 days · Don't stop now
            </div>
          </div>

          {/* Coach line */}
          <div style={{ marginTop: 24, padding: '14px 16px', borderRadius: 14, background: PACE.surface, border: `1px solid ${PACE.border}`, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 36, height: 36, borderRadius: 9, background: `${PACE.violet}26`, border: `1px solid ${PACE.violet}55`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>📣</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 700, fontSize: 14.5 }}>"Easy day — 5K to keep the fire."</div>
              <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 2 }}>Coach Pace · adapt from planner</div>
            </div>
          </div>

          {/* Insurance card */}
          <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 12, background: 'rgba(61,214,140,0.08)', border: `1px solid rgba(61,214,140,0.35)`, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: `${PACE.teal}26`, border: `1px solid ${PACE.teal}55`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>🛡</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 13.5 }}>Streak insurance · 1 grace day</div>
              <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 2 }}>Auto-bridges one missed day this month</div>
            </div>
            <PChip kind="teal" size="sm">Ready</PChip>
          </div>

          <div style={{ flex: 1 }} />

          <button style={{
            width: '100%', padding: '17px 0', border: 'none', borderRadius: 14,
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 17,
            letterSpacing: '0.02em', textTransform: 'uppercase',
            boxShadow: `0 8px 22px rgba(255,107,26,0.30)`,
          }}>Crush it today →</button>
        </div>
      </div>
    </AndroidDevice>
  );
}

Object.assign(window, { PaceAchievementUnlock, PaceYearInReviewCinematic, PaceMotivation });
