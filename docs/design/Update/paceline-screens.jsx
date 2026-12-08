// paceline-screens.jsx — all screens for direction B (PACELINE)

// ─────────────────────────────────────────────────────────────
// Brand sheet
// ─────────────────────────────────────────────────────────────
function PaceBrand() {
  return (
    <div style={{
      width: 720, height: 540, background: PACE.bg, color: PACE.text,
      fontFamily: PACE.display, padding: 40, position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', right: -120, top: -120, width: 380, height: 380,
        background: 'radial-gradient(circle, rgba(255,107,26,0.22), transparent 65%)' }} />
      <div style={{ position: 'absolute', left: -100, bottom: -160, width: 360, height: 360,
        background: 'radial-gradient(circle, rgba(124,91,255,0.16), transparent 65%)' }} />

      <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <PChip kind="ghost">Direction B · PACELINE</PChip>
          <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em' }}>v0.3 · android · dark</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <PaceMark size={104} fg={PACE.orange} bg={PACE.bg} />
          <div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 92, letterSpacing: '-0.055em', lineHeight: 0.85 }}>
              PACELINE<span style={{ color: PACE.orange }}>.</span>
            </div>
            <div style={{ fontFamily: PACE.mono, fontSize: 12, color: PACE.textDim, marginTop: 6, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              Hold the line · claim the streets
            </div>
          </div>
        </div>

        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: 14 }}>
          <PBrandCell label="COLOR · ACTION / WIN / RIVAL / OWNER">
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flex: 1 }}>
              <div style={{ width: 96, height: 96, borderRadius: 12, background: PACE.orange }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
                <PSwatch c={PACE.yellow} l="WIN" />
                <PSwatch c={PACE.pink}   l="RIVAL" />
                <PSwatch c={PACE.violet} l="OWNER" />
                <PSwatch c={PACE.teal}   l="STREAK" />
              </div>
            </div>
          </PBrandCell>
          <PBrandCell label="JERSEY TYPE">
            <div><Jersey size={64}>248</Jersey></div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.06em', marginTop: 6 }}>
              Inter Tight 900 italic · tabular
            </div>
          </PBrandCell>
          <PBrandCell label="MOTIF · H3 HEX">
            <svg width="120" height="68" viewBox="0 0 120 68">
              <polygon points={pointyHex(22, 34, 20)} fill="rgba(255,107,26,0.45)" stroke={PACE.orange} strokeWidth="1.6" />
              <polygon points={pointyHex(56, 34, 20)} fill="rgba(255,217,61,0.35)" stroke={PACE.yellow} strokeWidth="1.6" />
              <polygon points={pointyHex(90, 34, 20)} fill="rgba(255,62,165,0.30)" stroke={PACE.pink}   strokeWidth="1.6" />
            </svg>
          </PBrandCell>
        </div>
      </div>
    </div>
  );
}
function PBrandCell({ label, children }) {
  return (
    <div style={{ background: PACE.surface, border: `1px solid ${PACE.border}`, borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em' }}>{label}</div>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', marginTop: 8 }}>{children}</div>
    </div>
  );
}
function PSwatch({ c, l }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ width: 18, height: 18, borderRadius: 4, background: c }} />
      <span style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.08em' }}>{l}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Onboarding
// ─────────────────────────────────────────────────────────────
function PaceOnboarding() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ position: 'absolute', width: 380, height: 380, borderRadius: '50%', right: -160, top: -80,
          background: 'radial-gradient(circle, rgba(255,107,26,0.30), transparent 65%)' }} />
        <div style={{ position: 'absolute', width: 360, height: 360, borderRadius: '50%', left: -160, bottom: 100,
          background: 'radial-gradient(circle, rgba(124,91,255,0.18), transparent 65%)' }} />

        <div style={{ position: 'relative', padding: '20px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <PaceMark size={32} fg={PACE.orange} bg={PACE.bg} />
          <span style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Skip</span>
        </div>

        <div style={{ flex: 1, padding: '20px 24px 30px', position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          <div style={{ display: 'flex', gap: 5, marginBottom: 18 }}>
            <div style={{ width: 22, height: 3, background: PACE.orange, borderRadius: 2 }} />
            <div style={{ width: 22, height: 3, background: 'rgba(255,255,255,0.16)', borderRadius: 2 }} />
            <div style={{ width: 22, height: 3, background: 'rgba(255,255,255,0.16)', borderRadius: 2 }} />
          </div>

          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 60, lineHeight: 0.92, letterSpacing: '-0.045em' }}>
            Every step<br/>is a claim.
          </div>
          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 60, lineHeight: 0.92, letterSpacing: '-0.045em', color: PACE.orange }}>
            Run yours.
          </div>

          <p style={{ marginTop: 18, fontSize: 15, lineHeight: 1.5, color: PACE.textDim }}>
            Close a loop to capture turf on the map. Run open routes for streaks and distance. Defend what's yours — it decays every twelve hours.
          </p>

          <div style={{ marginTop: 18, display: 'flex', gap: 8 }}>
            <PaceActTile icon="loop" label="Loop"       sub="Capture turf" active />
            <PaceActTile icon="back" label="Out & back" sub="Streak + km" />
            <PaceActTile icon="free" label="Free"       sub="Just run" />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 24 }}>
            <button style={{
              flex: 1, padding: '15px 0', border: 'none', borderRadius: 12,
              background: PACE.orange, color: '#0B0D12',
              fontFamily: PACE.display, fontWeight: 900, fontSize: 15, fontStyle: 'italic',
              letterSpacing: '0.02em', textTransform: 'uppercase',
              boxShadow: `0 6px 16px rgba(255,107,26,0.30)`,
            }}>Get started</button>
            <div style={{ width: 52, height: 52, borderRadius: 12, border: `1px solid ${PACE.borderHi}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: PACE.text, fontWeight: 700 }}>→</div>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Auth
// ─────────────────────────────────────────────────────────────
function PaceAuth() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', width: 460, height: 460, borderRadius: '50%', right: -180, top: -160,
          background: 'radial-gradient(circle, rgba(255,107,26,0.22), transparent 65%)' }} />
        <div style={{ position: 'absolute', width: 360, height: 360, borderRadius: '50%', left: -140, bottom: 60,
          background: 'radial-gradient(circle, rgba(124,91,255,0.16), transparent 65%)' }} />

        <div style={{ position: 'relative', padding: '40px 24px 28px', display: 'flex', flexDirection: 'column', height: '100%' }}>
          <PaceMark size={32} fg={PACE.orange} bg={PACE.bg} />
          <div style={{ flex: 1 }} />

          <PChip kind="ghost">Player · returning</PChip>
          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 52, lineHeight: 0.95, letterSpacing: '-0.04em', marginTop: 10 }}>
            Welcome back,<br/>
            <span style={{ color: PACE.orange }}>runner.</span>
          </div>

          <p style={{ marginTop: 12, color: PACE.textDim, fontSize: 14, lineHeight: 1.5 }}>
            Your turf hasn't moved — but rivals have been busy.
          </p>

          <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <PField label="Email"    value="kira@paceline.run" />
            <PField label="Password" value="••••••••••" trailing="Show" />
          </div>

          <button style={{
            marginTop: 18, padding: 16, border: 'none', borderRadius: 12,
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontWeight: 900, fontSize: 15, fontStyle: 'italic',
            letterSpacing: '0.02em', textTransform: 'uppercase',
            boxShadow: `0 6px 18px rgba(255,107,26,0.25)`,
          }}>Continue →</button>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, fontFamily: PACE.mono, fontSize: 11.5, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            <span style={{ color: PACE.textDim }}>Forgot?</span>
            <span style={{ color: PACE.text }}>Create account →</span>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

Object.assign(window, { PaceBrand, PaceOnboarding, PaceAuth, PBrandCell, PSwatch });
