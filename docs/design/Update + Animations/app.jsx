// app.jsx — PACELINE only (direction A deprecated). Top section nav + all artboards.

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "paceAccent": "#FF6B1A",
  "density": "regular",
  "showTrails": true,
  "showMascot": true
}/*EDITMODE-END*/;

// ─────────────────────────────────────────────────────────────
// Sticky section navigator — chips at top, jumps to any section
// Uses a synthetic wheel event with a tiny deltaX to ensure the
// canvas treats it as a trackpad pan (not a mouse-wheel zoom).
// ─────────────────────────────────────────────────────────────
const PACE_SECTIONS = [
  { id: 'hero',            label: 'Hero reveal',     icon: '🎬', group: 'Highlights' },
  { id: 'unlock',          label: 'Achievement pop', icon: '⚡', group: 'Highlights' },
  { id: 'recap',           label: 'Year recap',      icon: '🎉', group: 'Highlights' },
  { id: 'brand',           label: 'Brand system',    icon: '🎽', group: 'Foundations' },
  { id: 'onboarding',      label: 'Onboarding',      icon: '👋', group: 'Foundations' },
  { id: 'team',            label: 'Team picker',     icon: '🏳', group: 'Foundations' },
  { id: 'home',            label: 'Home',            icon: '🏠', group: 'Core' },
  { id: 'live',            label: 'Live activity',   icon: '▶',  group: 'Core' },
  { id: 'post',            label: 'Post-run',        icon: '🏁', group: 'Core' },
  { id: 'map',             label: 'Territory map',   icon: '🗺', group: 'Core' },
  { id: 'profile',         label: 'Profile',         icon: '👤', group: 'Core' },
  { id: 'settings',        label: 'Settings',        icon: '⚙',  group: 'Core' },
  { id: 'social',          label: 'Social',          icon: '📣', group: 'Community' },
  { id: 'progress',        label: 'Progress',        icon: '🏆', group: 'Progress' },
  { id: 'planning',        label: 'Planning',        icon: '📅', group: 'Progress' },
  { id: 'alerts',          label: 'Inbox & quests',  icon: '✉',  group: 'Progress' },
  { id: 'motivation',      label: 'Streak booster',  icon: '🔥', group: 'Highlights' },
];

function PaceSectionNav() {
  const [active, setActive] = React.useState('hero');
  const [open, setOpen] = React.useState(true);
  const railRef = React.useRef(null);

  const panTo = (id) => {
    const vp = document.querySelector('.design-canvas');
    const sec = document.querySelector(`[data-dc-section="${id}"]`);
    if (!vp || !sec) return;
    const vpRect = vp.getBoundingClientRect();
    const secRect = sec.getBoundingClientRect();
    const targetY = vpRect.top + 130;     // sit below the nav bar
    const targetX = vpRect.left + 80;
    const deltaY = secRect.top - targetY;
    const deltaX = secRect.left - targetX;
    // Force the trackpad-pan branch by including non-zero deltaX with float
    // deltaY — mouse-wheel detection requires integer pixel multiples of 40
    // or 100 with deltaX===0, so a 0.001 delta and fractional total keeps us
    // in pan territory regardless of the y magnitude.
    const ev = new WheelEvent('wheel', {
      deltaY: deltaY + 0.0001,
      deltaX: deltaX + 0.001,
      bubbles: true, cancelable: true,
    });
    vp.dispatchEvent(ev);
    setActive(id);
  };

  // Track which section is currently in view (rough — uses the closest
  // [data-dc-section] to the top-left of the viewport).
  React.useEffect(() => {
    const tick = () => {
      const vp = document.querySelector('.design-canvas');
      if (!vp) return;
      const vpRect = vp.getBoundingClientRect();
      const probeY = vpRect.top + 180;
      const probeX = vpRect.left + 200;
      const secs = document.querySelectorAll('[data-dc-section]');
      let best = null, bestDist = Infinity;
      secs.forEach(s => {
        const r = s.getBoundingClientRect();
        // closest section whose top is at/above the probe
        if (r.top > probeY) return;
        const dist = probeY - r.top;
        if (dist < bestDist) { bestDist = dist; best = s.dataset.dcSection; }
      });
      if (best && best !== active) setActive(best);
    };
    const id = setInterval(tick, 600);
    return () => clearInterval(id);
  }, [active]);

  // Scroll active chip into view inside the rail
  React.useEffect(() => {
    if (!railRef.current) return;
    const el = railRef.current.querySelector(`[data-nav-id="${active}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pr = railRef.current.getBoundingClientRect();
    if (r.left < pr.left + 20 || r.right > pr.right - 20) {
      const target = el.offsetLeft - railRef.current.clientWidth / 2 + el.clientWidth / 2;
      railRef.current.scrollLeft = target;
    }
  }, [active]);

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
      pointerEvents: 'none',
    }}>
      <style>{`
        .pace-nav-rail::-webkit-scrollbar { display: none; }
        .pace-nav-rail { scrollbar-width: none; }
      `}</style>
      <div style={{ pointerEvents: 'auto', margin: '12px auto 0', maxWidth: 'calc(100vw - 24px)',
        background: 'rgba(11,13,18,0.78)', backdropFilter: 'blur(24px) saturate(160%)',
        border: '1px solid rgba(255,255,255,0.12)', borderRadius: 14, padding: open ? '10px 12px 10px 14px' : '8px 12px',
        boxShadow: '0 10px 40px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.04) inset',
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        {/* Brand */}
        <div onClick={() => panTo('hero')} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flexShrink: 0, paddingRight: 6, borderRight: '1px solid rgba(255,255,255,0.08)' }}>
          <PaceMark size={26} fg="#FF6B1A" bg="#0B0D12" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 14, color: '#F5F2EE', letterSpacing: '-0.025em', lineHeight: 1 }}>PACELINE</div>
            <div style={{ fontFamily: PACE.mono, fontSize: 8.5, color: 'rgba(245,242,238,0.5)', letterSpacing: '0.12em', marginTop: 2 }}>DESIGN · v0.4</div>
          </div>
        </div>

        {open && (
          <div ref={railRef} className="pace-nav-rail" style={{
            flex: 1, display: 'flex', gap: 4, overflowX: 'auto', alignItems: 'center',
            padding: '2px 2px', scrollBehavior: 'smooth',
          }}>
            {PACE_SECTIONS.map(s => {
              const on = active === s.id;
              return (
                <button key={s.id} data-nav-id={s.id} onClick={() => panTo(s.id)}
                  style={{
                    flexShrink: 0, padding: '6px 10px', borderRadius: 8,
                    background: on ? '#FF6B1A' : 'rgba(255,255,255,0.04)',
                    color: on ? '#0B0D12' : '#F5F2EE',
                    border: `1px solid ${on ? 'transparent' : 'rgba(255,255,255,0.08)'}`,
                    fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.04em',
                    textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6,
                    cursor: 'pointer', whiteSpace: 'nowrap',
                  }}>
                  <span style={{ fontSize: 13 }}>{s.icon}</span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <button onClick={() => setOpen(o => !o)} title={open ? 'Collapse nav' : 'Expand nav'} style={{
          flexShrink: 0, width: 32, height: 32, borderRadius: 8,
          background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
          color: '#F5F2EE', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: PACE.mono, fontSize: 14, fontWeight: 700,
        }}>{open ? '«' : '»'}</button>
      </div>

      {/* Help hint */}
      {open && (
        <div style={{ pointerEvents: 'auto', margin: '6px auto 0', maxWidth: 'calc(100vw - 24px)', textAlign: 'center',
          fontFamily: PACE.mono, fontSize: 9.5, color: 'rgba(245,242,238,0.4)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Tap a section · scroll/pan to roam · click any artboard to focus
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Interactive Post-Run hero — confetti + counter
// ─────────────────────────────────────────────────────────────
function PostRunHero() {
  const [step, setStep] = React.useState(0); // 0..4
  const steps = ['ARMED','DETECT','LOOP','FILL','TALLY'];

  const next = () => setStep(s => (s + 1) % 5);
  const reset = () => setStep(0);

  const showPath = step >= 2;
  const showFill = step >= 3;

  return (
    <div style={{ width: 820, height: 560, background: PACE.bg, borderRadius: 18, overflow: 'hidden', position: 'relative', display: 'flex', border: `1px solid ${PACE.border}` }}>
      {/* Left — map theatre */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', borderRight: `1px solid ${PACE.border}` }}>
        <HexMap width={520} height={560} r={26} pointy palette={PACE_OWNERS}
          ownership={(col, row) => {
            if (!showFill) return 'neutral';
            const d = Math.hypot(col - 8, row - 6.5);
            if (d < 3.4) return 'you';
            return 'neutral';
          }}
          bg={PACE.bg} showStreets={true} glowKey="you" />
        <svg width="520" height="560" viewBox="0 0 520 560" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <defs>
            <filter id="heroglow"><feGaussianBlur stdDeviation="8"/></filter>
          </defs>
          {showPath && (
            <>
              <path d="M 130 380 Q 110 230 240 180 Q 380 145 425 280 Q 440 410 305 440 Q 175 460 130 380 Z"
                fill={showFill ? "rgba(255,107,26,0.10)" : "none"}
                stroke={PACE.orange} strokeWidth="34" opacity="0.30" filter="url(#heroglow)"
                strokeDasharray="1500" strokeDashoffset={step === 2 ? 1500 : 0}
                style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(.65,.05,.36,1)' }} />
              <path d="M 130 380 Q 110 230 240 180 Q 380 145 425 280 Q 440 410 305 440 Q 175 460 130 380 Z"
                fill="none" stroke={PACE.orange} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
                strokeDasharray="1500" strokeDashoffset={step === 2 ? 1500 : 0}
                style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(.65,.05,.36,1)' }} />
              <circle cx="130" cy="380" r="9" fill="#fff" stroke={PACE.orange} strokeWidth="3"/>
            </>
          )}
        </svg>

        {step >= 3 && <Sparkles count={14} color={PACE.yellow} area={{ w: 520, h: 560 }} />}
        {step === 4 && <Confetti count={60} originX={50} originY={50} deps={[step]} />}

        <div style={{ position: 'absolute', top: 18, left: 18, display: 'flex', gap: 6 }}>
          {step === 0 && <PChip kind="ghost">Tap to begin</PChip>}
          {step === 1 && <PChip kind="violet">Analysing…</PChip>}
          {step === 2 && <PChip kind="orange">● Loop closed</PChip>}
          {step === 3 && <PChip kind="orange">● Loop closed</PChip>}
          {step === 3 && <PChip kind="violet">Claiming cells</PChip>}
          {step === 4 && <PChip kind="orange">● Loop closed</PChip>}
          {step === 4 && <PChip kind="teal">Verified 0.97</PChip>}
        </div>

        <div style={{ position: 'absolute', bottom: 18, left: 18, fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em' }}>
          REVEAL · {String(step + 1).padStart(2, '0')}/05 · {steps[step]}
        </div>
      </div>

      {/* Right — counter + meta */}
      <div style={{ width: 300, background: PACE.bg, padding: '28px 24px', display: 'flex', flexDirection: 'column', color: PACE.text }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PaceMark size={26} fg={PACE.orange} bg={PACE.bg} />
          <span style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Post-run reveal · hero</span>
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {step < 2 && (
            <>
              <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 32, letterSpacing: '-0.03em', lineHeight: 1.05, color: PACE.textDim }}>
                Looking at<br/>your tracks…
              </div>
              <div style={{ marginTop: 14, fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textFaint, letterSpacing: '0.05em', lineHeight: 1.6, textTransform: 'uppercase' }}>
                Cleaning GPS · clipping outliers<br/>
                Rebuilding the path
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <PChip kind="orange" size="sm">Loop verified</PChip>
              <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 36, lineHeight: 1.05, marginTop: 8, letterSpacing: '-0.03em' }}>
                You closed<br/>the loop.
              </div>
              <div style={{ marginTop: 8, fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                5.24km · 0.21 km² enclosed
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <PChip kind="orange" size="sm">Claiming</PChip>
              <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 34, lineHeight: 1.05, marginTop: 8, letterSpacing: '-0.03em' }}>
                Claiming<br/>the blocks…
              </div>
              <div style={{ marginTop: 16, height: 6, background: PACE.surface, borderRadius: 3 }}>
                <div style={{ height: '100%', width: '74%', background: PACE.orange, borderRadius: 3,
                  transition: 'width 1.6s cubic-bezier(.16,.84,.4,1)' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                <span><CounterText to={31} duration={1500} deps={[step]} /> / 42</span><span>+ 4 from Kai</span>
              </div>
            </>
          )}
          {step === 4 && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <PChip kind="orange" size="sm">Turf captured</PChip>
                <PChip kind="ghost" size="sm">+1,840 pts</PChip>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8, lineHeight: 0.9 }}>
                <Jersey size={104} color={PACE.orange}>
                  +<CounterText to={42} duration={1400} deps={[step]} />
                </Jersey>
                <div>
                  <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 800, fontSize: 22 }}>BLOCKS</div>
                  <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>
                    38 new · 4 from <span style={{ color: PACE.pink, fontWeight: 700 }}>Kai</span>
                  </div>
                </div>
              </div>
              <div style={{ marginTop: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {[['33:18','Time'],['6:21','/km'],['+1,840','Pts'],['#3 ↑','Rank']].map(([v, l]) => (
                  <div key={l} style={{ background: PACE.surface, borderRadius: 8, padding: '8px 10px', border: `1px solid ${PACE.border}` }}>
                    <Jersey size={16} color={PACE.text}>{v}</Jersey>
                    <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={reset} style={{ padding: '12px 14px', borderRadius: 10, border: `1px solid ${PACE.border}`, background: PACE.surface, color: PACE.textDim, fontFamily: PACE.mono, fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', cursor: 'pointer', textTransform: 'uppercase' }}>Reset</button>
          <button onClick={next} style={{
            flex: 1, padding: '13px 0', borderRadius: 10, border: 'none',
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 14, letterSpacing: '0.04em',
            cursor: 'pointer', boxShadow: `0 6px 18px rgba(255,107,26,0.30)`, textTransform: 'uppercase',
          }}>
            {step === 4 ? 'Replay ↺' : 'Next →'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Tweaks
// ─────────────────────────────────────────────────────────────
function TweaksApp() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  return (
    <TweaksPanel title="Tweaks">
      <TweakSection label="Look" />
      <TweakColor label="Action color" value={t.paceAccent}
        options={['#FF6B1A', '#FF3EA5', '#FFD93D', '#3DD68C']}
        onChange={(v) => setTweak('paceAccent', v)} />
      <TweakSection label="Layout" />
      <TweakRadio label="Spacing" value={t.density}
        options={['compact','regular','comfy']}
        onChange={(v) => setTweak('density', v)} />
      <TweakSection label="Fun" />
      <TweakToggle label="Route trails" value={t.showTrails}
        onChange={(v) => setTweak('showTrails', v)} />
      <TweakToggle label="Running mascot" value={t.showMascot}
        onChange={(v) => setTweak('showMascot', v)} />
    </TweaksPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// The Canvas
// ─────────────────────────────────────────────────────────────
function App() {
  return (
    <React.Fragment>
      <PaceSectionNav />
      <DesignCanvas>
        <DCSection id="hero" title="Post-run reveal · interactive hero"
          subtitle="Tap NEXT to play the reveal: armed → detect → loop closed → claiming → tally with counter + confetti.">
          <DCArtboard id="hero" label="Reveal · clickable" width={820} height={560}>
            <PostRunHero />
          </DCArtboard>
        </DCSection>

        <DCSection id="unlock" title="Achievement unlock · the moment"
          subtitle="Set-piece celebration. Confetti, sparkle field, pulse rings, animated hex badge. Tap Replay 🎉 to re-fire the burst.">
          <DCArtboard id="unlock" label="Achievement pop" width={360} height={780}>
            <PaceAchievementUnlock />
          </DCArtboard>
          <DCArtboard id="motivation" label="Daily check-in" width={360} height={780}>
            <PaceMotivation />
          </DCArtboard>
        </DCSection>

        <DCSection id="recap" title="Year-in-Review · cinematic reveal"
          subtitle="Auto-stages over 4 beats: '2025' → counted-up km → headline cards slide in → CTA. Built for the shareable image flow.">
          <DCArtboard id="recap" label="Year recap (animated)" width={360} height={780}>
            <PaceYearInReviewCinematic />
          </DCArtboard>
        </DCSection>

        <DCSection id="brand" title="Brand & system"
          subtitle="Sport-competitive with a fun twist. Inter Tight 900 italic for jersey numbers, orange action color, sport-chip controls, hex motif.">
          <DCArtboard id="pace-brand" label="Brand sheet" width={720} height={540}>
            <PaceBrand />
          </DCArtboard>
        </DCSection>

        <DCSection id="onboarding" title="Onboarding & sign-in"
          subtitle="Introduces three activity types up front: Loop (claims turf), Out & back, Free run.">
          <DCArtboard id="pace-onb"  label="Onboarding" width={360} height={780}>
            <PaceOnboarding />
          </DCArtboard>
          <DCArtboard id="pace-auth" label="Sign in" width={360} height={780}>
            <PaceAuth />
          </DCArtboard>
        </DCSection>

        <DCSection id="team" title="Team picker"
          subtitle="Pick one of 4 colour teams. Every run scores for the team. 1-week cooldown to switch.">
          <DCArtboard id="pace-team" label="Team picker" width={360} height={780}>
            <PaceTeamPicker />
          </DCArtboard>
        </DCSection>

        <DCSection id="home" title="Home dashboard · Solo / Team / Bundesland"
          subtitle="Mode toggle adapts the hero card. Solo = personal turf count. Team = weekly km target with checkpoint marker. Bundesland = region bar chart. Inbox unread badge, streak chip, animated counters.">
          <DCArtboard id="pace-home-v2" label="Home · modes" width={360} height={780}>
            <PaceHomeV2 />
          </DCArtboard>
          <DCArtboard id="pace-home" label="Home · v1" width={360} height={780}>
            <PaceHome />
          </DCArtboard>
        </DCSection>

        <DCSection id="live" title="Live activity · loop / open / walk"
          subtitle="Live adapts to mode. Loop = closing-loop ring. Open = streak meter. Walk-Capture = per-cell dwell timer (30s to claim), 0.5× score, 6h cooldown.">
          <DCArtboard id="pace-live-loop"  label="Live (loop)" width={360} height={780}>
            <PaceLive type="loop" />
          </DCArtboard>
          <DCArtboard id="pace-live-open"  label="Live (open)" width={360} height={780}>
            <PaceLive type="open" />
          </DCArtboard>
          <DCArtboard id="pace-live-touch" label="Walk-Capture" width={360} height={780}>
            <PaceLiveTouch />
          </DCArtboard>
        </DCSection>

        <DCSection id="post" title="Post-run summary"
          subtitle="Two states: loop closed (turf captured + animated +42) and open run (streak + distance, no claim — nudges toward a future loop).">
          <DCArtboard id="pace-post-loop" label="Loop closed" width={360} height={780}>
            <PacePostRunLoop />
          </DCArtboard>
          <DCArtboard id="pace-post-open" label="Open route" width={360} height={780}>
            <PacePostRunOpen />
          </DCArtboard>
        </DCSection>

        <DCSection id="map" title="Territory map"
          subtitle="Translucent hex fills coloured by owner. Hover an avatar marker for holder + decay info. Cell detail card pinned bottom.">
          <DCArtboard id="pace-map" label="Map" width={360} height={780}>
            <PaceMap />
          </DCArtboard>
        </DCSection>

        <DCSection id="profile" title="Profile · the paceline"
          subtitle="14-day holding sparkline. Daily 'paceline' leaderboard with delta arrows, your row pinned in orange.">
          <DCArtboard id="pace-profile" label="Profile" width={360} height={780}>
            <PaceProfile />
          </DCArtboard>
        </DCSection>

        <DCSection id="settings" title="Settings & privacy zones"
          subtitle="Battery / Balanced / High-accuracy tracking profile. Privacy zones with map-pin tiles.">
          <DCArtboard id="pace-set" label="Settings" width={360} height={780}>
            <PaceSettings />
          </DCArtboard>
        </DCSection>

        <DCSection id="social" title="Social"
          subtitle="Activity feed with kudos + reactions (👏 💪 🔥 🤯 ⚡) + comments. Group-run lobby with invite code + joint-capture credit. Live spectator (5s poll, 60s position TTL).">
          <DCArtboard id="pace-feed"      label="Activity feed" width={360} height={780}>
            <PaceFeed />
          </DCArtboard>
          <DCArtboard id="pace-lobby"     label="Group run · lobby" width={360} height={780}>
            <PaceGroupLobby />
          </DCArtboard>
          <DCArtboard id="pace-spectator" label="Live spectator" width={360} height={780}>
            <PaceSpectator />
          </DCArtboard>
        </DCSection>

        <DCSection id="progress" title="Progress & trophies"
          subtitle="28 achievements across 8 categories with progress bars + 'nearly there' sort. Trophy Room aggregates lifetime milestones + team-challenge wins. Lifetime stats dashboard with year-by-year bar chart + PRs.">
          <DCArtboard id="pace-achievements" label="Achievements" width={360} height={780}>
            <PaceAchievements />
          </DCArtboard>
          <DCArtboard id="pace-trophy"   label="Trophy room" width={360} height={780}>
            <PaceTrophyRoom />
          </DCArtboard>
          <DCArtboard id="pace-lifetime" label="Lifetime stats" width={360} height={780}>
            <PaceLifetime />
          </DCArtboard>
        </DCSection>

        <DCSection id="planning" title="Planning & history"
          subtitle="Weekly workout planner. Calendar history (heatmap-style month grid). Per-km splits with pace-zone (Z1-Z5) coloured bars + fastest-split star. Saved routes library.">
          <DCArtboard id="pace-planner"  label="Weekly planner" width={360} height={780}>
            <PacePlanner />
          </DCArtboard>
          <DCArtboard id="pace-calendar" label="Calendar" width={360} height={780}>
            <PaceCalendar />
          </DCArtboard>
          <DCArtboard id="pace-splits"   label="Pace-zone splits" width={360} height={780}>
            <PaceSplits />
          </DCArtboard>
          <DCArtboard id="pace-routes"   label="Saved routes" width={360} height={780}>
            <PaceSavedRoutes />
          </DCArtboard>
        </DCSection>

        <DCSection id="alerts" title="Inbox & challenges"
          subtitle="Notification inbox with category-coloured rows, push-merge ('x12 within 5 min'). Challenges screen: team-wide weekly + user-created challenges.">
          <DCArtboard id="pace-inbox"      label="Inbox" width={360} height={780}>
            <PaceInbox />
          </DCArtboard>
          <DCArtboard id="pace-challenges" label="Challenges" width={360} height={780}>
            <PaceChallenges />
          </DCArtboard>
        </DCSection>

        <DCSection id="motivation" title="Streak booster"
          subtitle="Daily fitness check-in. Big animated streak number with growing fire, coach line, streak-insurance card (1 grace day per month auto-bridges a missing run).">
          <DCArtboard id="motivation-card" label="Streak booster" width={360} height={780}>
            <PaceMotivation />
          </DCArtboard>
        </DCSection>
      </DesignCanvas>
      <TweaksApp />
    </React.Fragment>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
