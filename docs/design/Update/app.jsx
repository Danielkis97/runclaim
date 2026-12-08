// app.jsx — top-level composition for the RunClaim → Paceline design exploration.

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "claimAccent": "#C7F23A",
  "paceAccent": "#FF6B1A",
  "density": "regular",
  "showTrails": true
}/*EDITMODE-END*/;

// ─────────────────────────────────────────────────────────────
// Interactive Post-Run hero — clickable reveal sequence
// ─────────────────────────────────────────────────────────────
function PostRunHero() {
  const [step, setStep] = React.useState(0); // 0..4
  const steps = ['ARMED','DETECT','LOOP','FILL','TALLY'];

  const next = () => setStep(s => (s + 1) % 5);
  const reset = () => setStep(0);

  const showPath = step >= 2;
  const showFill = step >= 3;

  // animated count up
  const [n, setN] = React.useState(0);
  React.useEffect(() => {
    if (step < 4) { setN(0); return; }
    let v = 0; const id = setInterval(() => {
      v += 2; if (v >= 42) { v = 42; clearInterval(id); }
      setN(v);
    }, 26);
    return () => clearInterval(id);
  }, [step]);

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

        {/* Top status */}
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
                <div style={{ height: '100%', width: '74%', background: PACE.orange, borderRadius: 3 }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                <span>31 / 42</span><span>+ 4 from Kai</span>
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
                <Jersey size={104} color={PACE.orange}>+{n}</Jersey>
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

        {/* controls */}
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
      <TweakSection label="CLAIM (A)" />
      <TweakColor label="Accent" value={t.claimAccent}
        options={['#C7F23A', '#FFB02E', '#40E0D0', '#FF5959']}
        onChange={(v) => setTweak('claimAccent', v)} />
      <TweakSection label="PACELINE (B)" />
      <TweakColor label="Action color" value={t.paceAccent}
        options={['#FF6B1A', '#FF3EA5', '#FFD93D', '#3DD68C']}
        onChange={(v) => setTweak('paceAccent', v)} />
      <TweakSection label="Density" />
      <TweakRadio label="Spacing" value={t.density}
        options={['compact','regular','comfy']}
        onChange={(v) => setTweak('density', v)} />
      <TweakToggle label="Show route trails" value={t.showTrails}
        onChange={(v) => setTweak('showTrails', v)} />
    </TweaksPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// The Canvas
// ─────────────────────────────────────────────────────────────
function App() {
  return (
    <React.Fragment>
      <DesignCanvas>
        <DCSection id="hero" title="Post-run reveal · interactive hero"
          subtitle="Tap NEXT to play the reveal sequence: armed → detect → loop closed → claiming → tally with counting +42.">
          <DCArtboard id="hero" label="Reveal · clickable" width={820} height={560}>
            <PostRunHero />
          </DCArtboard>
        </DCSection>

        <DCSection id="brand" title="Brand & system"
          subtitle="Two directions. CLAIM = tactical / acid-lime on graphite (iOS). PACELINE = athletic / orange + jersey type (Android, sport-competitive).">
          <DCArtboard id="claim-brand" label="A · CLAIM" width={720} height={540}>
            <ClaimBrand />
          </DCArtboard>
          <DCArtboard id="pace-brand" label="B · PACELINE" width={720} height={540}>
            <PaceBrand />
          </DCArtboard>
        </DCSection>

        <DCSection id="onboarding" title="Onboarding & Auth"
          subtitle="PACELINE introduces three activity types up front: Loop (claims turf), Out & back, Free run.">
          <DCArtboard id="claim-onb" label="A · Onboarding" width={360} height={780}>
            <ClaimOnboarding />
          </DCArtboard>
          <DCArtboard id="claim-auth" label="A · Sign in" width={360} height={780}>
            <ClaimAuth />
          </DCArtboard>
          <DCArtboard id="pace-onb" label="B · Onboarding" width={360} height={780}>
            <PaceOnboarding />
          </DCArtboard>
          <DCArtboard id="pace-auth" label="B · Sign in" width={360} height={780}>
            <PaceAuth />
          </DCArtboard>
        </DCSection>

        <DCSection id="home" title="Home dashboard · Solo / Team / Bundesland"
          subtitle="Game mode toggle. Team mode shows weekly KM target with yellow checkpoint marker. Bundesland mode shows region bar-chart (cells/km efficiency). Inbox unread badge, streak chip in header.">
          <DCArtboard id="claim-home" label="A · Home" width={360} height={780}>
            <ClaimHome />
          </DCArtboard>
          <DCArtboard id="pace-home" label="B · Home (v1)" width={360} height={780}>
            <PaceHome />
          </DCArtboard>
          <DCArtboard id="pace-home-v2" label="B · Home v2 (with modes)" width={360} height={780}>
            <PaceHomeV2 />
          </DCArtboard>
        </DCSection>

        <DCSection id="onboarding-extra" title="Onboarding · team picker"
          subtitle="New onboarding step: pick one of the 4 colour teams. 1-week cooldown to switch — surfaced inline.">
          <DCArtboard id="pace-team" label="B · Team picker" width={360} height={780}>
            <PaceTeamPicker />
          </DCArtboard>
        </DCSection>

        <DCSection id="live" title="Live activity · loop / open / walk"
          subtitle="Live adapts to mode. Loop = closing-loop ring. Open = streak meter. Walk-Capture = per-cell dwell timer (30s claim or 50m path), 0.5× score, 6h cooldown.">
          <DCArtboard id="claim-live" label="A · Live" width={360} height={780}>
            <ClaimLive />
          </DCArtboard>
          <DCArtboard id="pace-live-loop" label="B · Live (loop)" width={360} height={780}>
            <PaceLive type="loop" />
          </DCArtboard>
          <DCArtboard id="pace-live-open" label="B · Live (open)" width={360} height={780}>
            <PaceLive type="open" />
          </DCArtboard>
          <DCArtboard id="pace-live-touch" label="B · Walk-Capture" width={360} height={780}>
            <PaceLiveTouch />
          </DCArtboard>
        </DCSection>

        <DCSection id="post" title="Post-run summary"
          subtitle="Two PACELINE states: loop closed (turf captured) and open run (streak + distance, no claim — guides you toward a future loop).">
          <DCArtboard id="claim-post" label="A · Post-run" width={360} height={780}>
            <ClaimPostRun />
          </DCArtboard>
          <DCArtboard id="pace-post-loop" label="B · Loop closed" width={360} height={780}>
            <PacePostRunLoop />
          </DCArtboard>
          <DCArtboard id="pace-post-open" label="B · Open route" width={360} height={780}>
            <PacePostRunOpen />
          </DCArtboard>
        </DCSection>

        <DCSection id="map" title="Territory map"
          subtitle="Translucent hex fills coloured by owner. Hover an avatar marker for holder + decay info. Cell detail card pinned bottom.">
          <DCArtboard id="claim-map" label="A · Map" width={360} height={780}>
            <ClaimMap />
          </DCArtboard>
          <DCArtboard id="pace-map" label="B · Map" width={360} height={780}>
            <PaceMap />
          </DCArtboard>
        </DCSection>

        <DCSection id="profile" title="Profile · the paceline"
          subtitle="14-day holding sparkline. Daily 'paceline' leaderboard with delta arrows, your row pinned in orange.">
          <DCArtboard id="claim-profile" label="A · Profile" width={360} height={780}>
            <ClaimProfile />
          </DCArtboard>
          <DCArtboard id="pace-profile" label="B · Profile" width={360} height={780}>
            <PaceProfile />
          </DCArtboard>
        </DCSection>

        <DCSection id="settings" title="Settings & privacy zones"
          subtitle="Battery / Balanced / High-accuracy tracking profile. Privacy zones with map-pin tiles.">
          <DCArtboard id="claim-set" label="A · Settings" width={360} height={780}>
            <ClaimSettings />
          </DCArtboard>
          <DCArtboard id="pace-set" label="B · Settings" width={360} height={780}>
            <PaceSettings />
          </DCArtboard>
        </DCSection>

        <DCSection id="social" title="PACELINE · Social"
          subtitle="Activity feed with kudos + reactions (👏 💪 🔥 🤯 ⚡) + comments. Group-run lobby with invite code + joint-capture credit. Live spectator (5s spectator poll, 60s position TTL).">
          <DCArtboard id="pace-feed" label="Activity feed" width={360} height={780}>
            <PaceFeed />
          </DCArtboard>
          <DCArtboard id="pace-lobby" label="Group run · lobby" width={360} height={780}>
            <PaceGroupLobby />
          </DCArtboard>
          <DCArtboard id="pace-spectator" label="Live spectator" width={360} height={780}>
            <PaceSpectator />
          </DCArtboard>
        </DCSection>

        <DCSection id="progress" title="PACELINE · Progress & trophies"
          subtitle="28 achievements across 8 categories with progress bars + 'nearly there' sort. Trophy Room aggregates lifetime milestones + team-challenge wins. Lifetime stats dashboard with year-by-year bar chart + PRs. Year-in-Review shareable recap card.">
          <DCArtboard id="pace-achievements" label="Achievements" width={360} height={780}>
            <PaceAchievements />
          </DCArtboard>
          <DCArtboard id="pace-trophy" label="Trophy room" width={360} height={780}>
            <PaceTrophyRoom />
          </DCArtboard>
          <DCArtboard id="pace-lifetime" label="Lifetime stats" width={360} height={780}>
            <PaceLifetime />
          </DCArtboard>
          <DCArtboard id="pace-recap" label="Year-in-Review" width={360} height={780}>
            <PaceYearInReview />
          </DCArtboard>
        </DCSection>

        <DCSection id="planning" title="PACELINE · Planning & history"
          subtitle="Weekly workout planner with day-by-day session targets + auto-complete. Calendar history (heatmap-style month grid). Per-km splits with pace-zone (Z1-Z5) coloured bars + fastest-split star. Saved routes library.">
          <DCArtboard id="pace-planner" label="Weekly planner" width={360} height={780}>
            <PacePlanner />
          </DCArtboard>
          <DCArtboard id="pace-calendar" label="Calendar history" width={360} height={780}>
            <PaceCalendar />
          </DCArtboard>
          <DCArtboard id="pace-splits" label="Per-km splits · pace zones" width={360} height={780}>
            <PaceSplits />
          </DCArtboard>
          <DCArtboard id="pace-routes" label="Saved routes" width={360} height={780}>
            <PaceSavedRoutes />
          </DCArtboard>
        </DCSection>

        <DCSection id="alerts" title="PACELINE · Inbox & challenges"
          subtitle="Notification inbox with category-coloured rows, push-merge ('x12 within 5 min'), unread badge wired to Home. Challenges screen: team-wide weekly + user-created challenges (any metric, date window, friends).">
          <DCArtboard id="pace-inbox" label="Notification inbox" width={360} height={780}>
            <PaceInbox />
          </DCArtboard>
          <DCArtboard id="pace-challenges" label="Challenges" width={360} height={780}>
            <PaceChallenges />
          </DCArtboard>
        </DCSection>
      </DesignCanvas>
      <TweaksApp />
    </React.Fragment>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
