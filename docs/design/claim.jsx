// claim.jsx — Direction A: CLAIM — tactical, lime/graphite, iOS
// Brand · Onboarding · Auth · Home · Live · Post-run · Map · Profile · Settings

const CLAIM = {
  bg:        '#0B0F0D',
  surface:   '#141A17',
  surface2:  '#1B231F',
  border:    'rgba(255,255,255,0.07)',
  text:      '#F2F4F0',
  textDim:   'rgba(242,244,240,0.62)',
  textFaint: 'rgba(242,244,240,0.35)',
  accent:    '#C7F23A',   // acid lime
  accentDim: 'rgba(199,242,58,0.18)',
  danger:    '#FF5959',
  display:   "'Inter Tight', -apple-system, system-ui, sans-serif",
  mono:      "'Geist Mono', 'JetBrains Mono', ui-monospace, monospace",
};

// Small tactical hex glyph used as logo mark + section dividers
function ClaimMark({ size = 56, color = '#C7F23A', stroke = 2.5 }) {
  const r = size / 2 - 2;
  const cx = size / 2, cy = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <polygon points={flatHex(cx, cy, r)} fill="none" stroke={color} strokeWidth={stroke} />
      <polygon points={flatHex(cx, cy, r * 0.55)} fill={color} />
      <path d={`M${cx - r * 0.4} ${cy + r * 0.05} L${cx} ${cy - r * 0.35} L${cx + r * 0.4} ${cy + r * 0.05}`} fill="none" stroke="#0B0F0D" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CChip({ children, kind = 'default' }) {
  const styles = {
    default: { bg: CLAIM.surface2, color: CLAIM.text, bd: CLAIM.border },
    accent:  { bg: CLAIM.accent,    color: '#000',     bd: 'transparent' },
    ghost:   { bg: 'transparent',   color: CLAIM.textDim, bd: CLAIM.border },
    danger:  { bg: 'rgba(255,89,89,0.12)', color: CLAIM.danger, bd: 'rgba(255,89,89,0.3)' },
  }[kind];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '4px 9px', borderRadius: 4,
      fontFamily: CLAIM.mono, fontSize: 10.5, fontWeight: 600,
      letterSpacing: '0.06em', textTransform: 'uppercase',
      background: styles.bg, color: styles.color,
      border: `1px solid ${styles.bd}`,
    }}>{children}</span>
  );
}

// ─────────────────────────────────────────────────────────────
// Brand sheet
// ─────────────────────────────────────────────────────────────
function ClaimBrand() {
  return (
    <div style={{
      width: 720, height: 540, background: CLAIM.bg, color: CLAIM.text,
      fontFamily: CLAIM.display, padding: 40, position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', inset: 0, opacity: 0.18 }}>
        <HexMap width={720} height={540} r={28} palette={CLAIM_OWNERS}
          ownership={makeOwnership({ centerCol: 10, centerRow: 7, claimRadius: 3 })}
          bg={CLAIM.bg} showStreets={false} />
      </div>
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', height: '100%', gap: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <CChip kind="ghost">Direction A · CLAIM</CChip>
          <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.1em' }}>
            v0.1 · ios · dark
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <ClaimMark size={104} stroke={3.2} />
          <div>
            <div style={{ fontSize: 72, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 0.9 }}>
              RUN<span style={{ color: CLAIM.accent }}>·</span>CLAIM
            </div>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 12, color: CLAIM.textDim, marginTop: 8, letterSpacing: '0.06em' }}>
              CLOSE THE LOOP · OWN THE GROUND
            </div>
          </div>
        </div>

        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
          <BrandCell label="ACCENT" sub="oklch(0.93 .18 130)">
            <div style={{ display: 'flex', gap: 6 }}>
              <Swatch c={CLAIM.accent} big />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Swatch c="#FF5959" /><Swatch c="#59B4FF" /><Swatch c="#FFC459" />
              </div>
            </div>
          </BrandCell>
          <BrandCell label="TYPE" sub="display · mono">
            <div style={{ fontFamily: CLAIM.display, fontWeight: 900, fontSize: 30, letterSpacing: '-0.03em' }}>Aa Æg</div>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 13, color: CLAIM.textDim, marginTop: 4 }}>0123 · km / pts</div>
          </BrandCell>
          <BrandCell label="MOTIF" sub="flat-top hex">
            <svg width="80" height="60" viewBox="0 0 80 60">
              <polygon points={flatHex(20, 30, 18)} fill="none" stroke={CLAIM.accent} strokeWidth={1.5} />
              <polygon points={flatHex(47, 30, 18)} fill={CLAIM.accentDim} stroke={CLAIM.accent} strokeWidth={1.5} />
              <polygon points={flatHex(74, 30, 18)} fill={CLAIM.accent} />
            </svg>
          </BrandCell>
        </div>
      </div>
    </div>
  );
}
function BrandCell({ label, sub, children }) {
  return (
    <div style={{ background: CLAIM.surface, border: `1px solid ${CLAIM.border}`, padding: 16, display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.1em' }}>{label}</div>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', marginTop: 8 }}>{children}</div>
      <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.06em' }}>{sub}</div>
    </div>
  );
}
function Swatch({ c, big = false }) {
  return <div style={{ width: big ? 84 : 26, height: big ? 84 : 26, background: c }} />;
}

// ─────────────────────────────────────────────────────────────
// Onboarding (single screen — 'how it works')
// ─────────────────────────────────────────────────────────────
function ClaimOnboarding() {
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ height: 60 }} />
        <div style={{ padding: '0 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <ClaimMark size={32} stroke={2.2} />
          <span style={{ fontFamily: CLAIM.mono, fontSize: 11, color: CLAIM.textDim, letterSpacing: '0.08em' }}>SKIP</span>
        </div>

        <div style={{ flex: 1, padding: '32px 20px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <span style={{ width: 16, height: 2, background: CLAIM.accent }} />
              <span style={{ fontFamily: CLAIM.mono, fontSize: 11, color: CLAIM.accent, letterSpacing: '0.08em' }}>02 / 03</span>
            </div>
            <div style={{ fontSize: 44, fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 0.92 }}>
              CLOSE<br/>THE LOOP.<br/>
              <span style={{ color: CLAIM.accent }}>OWN</span> THE<br/>GROUND.
            </div>
            <p style={{ marginTop: 18, fontSize: 15, lineHeight: 1.45, color: CLAIM.textDim, maxWidth: 280 }}>
              Run any closed-loop path. We convert the interior to H3 hex cells and claim them in your name. Hold them and they generate points every 12h.
            </p>
          </div>

          {/* mini demo */}
          <div style={{ background: CLAIM.surface, border: `1px solid ${CLAIM.border}`, padding: 14, marginTop: 16 }}>
            <svg width="100%" viewBox="0 0 300 130" style={{ display: 'block' }}>
              <g opacity="0.6">
                {[0,1,2,3,4,5].map(i => (
                  <polygon key={i} points={flatHex(40 + i * 38, 65, 22)} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
                ))}
              </g>
              <g>
                {[1,2,3,4].map(i => (
                  <polygon key={i} points={flatHex(40 + i * 38, 65, 22)} fill={CLAIM.accentDim} stroke={CLAIM.accent} strokeWidth={1.5} />
                ))}
              </g>
              <path d="M30 50 Q 80 20 150 30 Q 230 40 250 80 Q 220 110 140 100 Q 60 95 30 70 Z"
                fill="none" stroke={CLAIM.accent} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textDim, letterSpacing: '0.06em' }}>
              <span>LOOP DETECTED</span>
              <span>+ 4 CELLS</span>
            </div>
          </div>

          <div style={{ marginTop: 18, display: 'flex', gap: 10, alignItems: 'center' }}>
            <div style={{ flex: 1, height: 4, background: CLAIM.surface2, position: 'relative' }}>
              <div style={{ position: 'absolute', inset: 0, width: '66%', background: CLAIM.accent }} />
            </div>
            <button style={{
              background: CLAIM.accent, color: '#000', border: 'none',
              padding: '14px 22px', fontFamily: CLAIM.display, fontWeight: 800, fontSize: 14,
              letterSpacing: '0.04em', textTransform: 'uppercase',
            }}>NEXT  →</button>
          </div>
        </div>
        <div style={{ height: 30 }} />
      </div>
    </IOSDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Auth
// ─────────────────────────────────────────────────────────────
function ClaimAuth() {
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', display: 'flex', flexDirection: 'column', position: 'relative' }}>
        {/* faded map behind */}
        <div style={{ position: 'absolute', inset: 0, opacity: 0.35, maskImage: 'linear-gradient(180deg,#000 0%, #000 40%, transparent 90%)', WebkitMaskImage: 'linear-gradient(180deg,#000 0%, #000 40%, transparent 90%)' }}>
          <HexMap width={360} height={780} r={26} palette={CLAIM_OWNERS}
            ownership={makeOwnership({ centerCol: 5, centerRow: 5, claimRadius: 2 })}
            bg={CLAIM.bg} showStreets={false} />
        </div>

        <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', padding: '60px 20px 30px' }}>
          <ClaimMark size={36} stroke={2.4} />
          <div style={{ flex: 1 }} />

          <div style={{ fontSize: 38, fontWeight: 900, letterSpacing: '-0.035em', lineHeight: 0.95 }}>
            LOG IN<br/>
            <span style={{ color: CLAIM.accent }}>RUN·CLAIM</span>
          </div>
          <p style={{ marginTop: 12, color: CLAIM.textDim, fontSize: 14, lineHeight: 1.5 }}>
            Your territory is held server-side. Sign in to recover it.
          </p>

          <div style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <CField label="EMAIL" value="kira@runclaim.app" />
            <CField label="PASSWORD" value="••••••••••" trailing="SHOW" />
          </div>

          <button style={{
            marginTop: 18, background: CLAIM.accent, color: '#000', border: 'none',
            padding: '16px 0', fontFamily: CLAIM.display, fontWeight: 800, fontSize: 15,
            letterSpacing: '0.04em', textTransform: 'uppercase', textAlign: 'center',
            cursor: 'pointer',
          }}>SIGN IN  →</button>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, fontFamily: CLAIM.mono, fontSize: 11.5, letterSpacing: '0.06em' }}>
            <span style={{ color: CLAIM.textDim }}>FORGOT</span>
            <span style={{ color: CLAIM.text }}>CREATE ACCOUNT →</span>
          </div>
        </div>
      </div>
    </IOSDevice>
  );
}
function CField({ label, value, trailing }) {
  return (
    <div style={{
      background: CLAIM.surface, border: `1px solid ${CLAIM.border}`,
      padding: '10px 14px',
    }}>
      <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.1em' }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 4 }}>
        <span style={{ flex: 1, fontSize: 15, color: CLAIM.text }}>{value}</span>
        {trailing && <span style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.accent, letterSpacing: '0.08em' }}>{trailing}</span>}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Home dashboard
// ─────────────────────────────────────────────────────────────
function ClaimHome() {
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header — flush at top */}
        <div style={{ padding: '54px 18px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar initials="KS" color={CLAIM.accent} size={28} />
            <div>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.08em' }}>SECTOR · BRKLN-N</div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Kira S.</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <IcoBtn>⚐</IcoBtn>
            <IcoBtn>≡</IcoBtn>
          </div>
        </div>

        {/* Hero stat */}
        <div style={{ padding: '6px 18px 14px' }}>
          <div style={{ fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textDim, letterSpacing: '0.1em' }}>HOLDING NOW</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
            <div style={{ fontSize: 62, fontWeight: 900, letterSpacing: '-0.045em', lineHeight: 1, color: CLAIM.accent }}>248</div>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 12, color: CLAIM.textDim, letterSpacing: '0.06em' }}>CELLS</div>
            <div style={{ flex: 1 }} />
            <CChip kind="accent">+18 24H</CChip>
          </div>
          <div style={{ marginTop: 8, height: 1, background: CLAIM.border }} />
          {/* tri stat row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', marginTop: 12, gap: 1, background: CLAIM.border }}>
            {[
              ['11,960', 'PTS · TODAY', CLAIM.text],
              ['2.1 km²','AREA',         CLAIM.text],
              ['#3',     'WEEKLY',       CLAIM.accent],
            ].map(([v, l, c], i) => (
              <div key={i} style={{ background: CLAIM.bg, padding: '10px 4px' }}>
                <div style={{ fontFamily: CLAIM.display, fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em', color: c }}>{v}</div>
                <div style={{ fontFamily: CLAIM.mono, fontSize: 9.5, color: CLAIM.textFaint, letterSpacing: '0.08em', marginTop: 2 }}>{l}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Mini map */}
        <div style={{ margin: '0 18px', position: 'relative', border: `1px solid ${CLAIM.border}` }}>
          <HexMap width={324} height={140} r={18} palette={CLAIM_OWNERS}
            ownership={makeOwnership({ centerCol: 7, centerRow: 3, claimRadius: 2.2 })}
            bg={CLAIM.surface} showStreets={true} />
          <div style={{ position: 'absolute', left: 10, top: 10, display: 'flex', gap: 5 }}>
            <CChip kind="accent">LIVE</CChip>
            <CChip kind="ghost">BRKLN-N</CChip>
          </div>
          <div style={{ position: 'absolute', right: 10, bottom: 10, display: 'flex', gap: 4 }}>
            <Avatar initials="MR" color="#FF5959" size={22} dark />
            <Avatar initials="JH" color="#59B4FF" size={22} dark />
            <Avatar initials="AP" color="#FFC459" size={22} dark />
          </div>
        </div>

        {/* CTA */}
        <div style={{ padding: '14px 18px 8px' }}>
          <button style={{
            width: '100%', background: CLAIM.accent, color: '#000', border: 'none',
            padding: '16px 0', fontFamily: CLAIM.display, fontWeight: 900, fontSize: 16,
            letterSpacing: '0.04em', textTransform: 'uppercase',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px',
          }}>
            <span>START RUN</span>
            <span style={{ fontFamily: CLAIM.mono, fontSize: 11 }}>HIGH-ACC · 12h DECAY</span>
          </button>
        </div>

        {/* Recent activities */}
        <div style={{ padding: '8px 18px', flex: 1, overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 11, color: CLAIM.textDim, letterSpacing: '0.1em' }}>RECENT</div>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textFaint, letterSpacing: '0.08em' }}>ALL  →</div>
          </div>
          {RECENT_ACTIVITIES.slice(0, 3).map((a, i) => (
            <div key={a.id} style={{
              display: 'flex', alignItems: 'center', padding: '10px 0',
              borderTop: i === 0 ? 'none' : `1px solid ${CLAIM.border}`, gap: 12,
            }}>
              <div style={{ width: 4, alignSelf: 'stretch', background: a.status === 'flagged' ? CLAIM.danger : CLAIM.accent }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{a.label}</div>
                <div style={{ fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textDim, letterSpacing: '0.05em', marginTop: 2 }}>{a.when.toUpperCase()}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: CLAIM.display, fontSize: 16, fontWeight: 800, letterSpacing: '-0.02em' }}>+{a.cells}</div>
                <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.06em' }}>{a.km} KM</div>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom tab bar */}
        <ClaimTabBar active="home" />
      </div>
    </IOSDevice>
  );
}

function IcoBtn({ children }) {
  return (
    <div style={{
      width: 34, height: 34, borderRadius: 2, background: CLAIM.surface,
      border: `1px solid ${CLAIM.border}`, color: CLAIM.text,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 16, fontWeight: 700,
    }}>{children}</div>
  );
}

function ClaimTabBar({ active = 'home' }) {
  const tabs = [
    { k: 'home',   l: 'BASE',  i: '⌂' },
    { k: 'map',    l: 'MAP',   i: '⬡' },
    { k: 'run',    l: 'RUN',   i: '▶', primary: true },
    { k: 'board',  l: 'BOARD', i: '☰' },
    { k: 'me',     l: 'ME',    i: '◉' },
  ];
  return (
    <div style={{
      borderTop: `1px solid ${CLAIM.border}`, background: CLAIM.bg,
      display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)',
      padding: '8px 4px 22px',
    }}>
      {tabs.map(t => {
        const on = t.k === active;
        if (t.primary) {
          return (
            <div key={t.k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
              <div style={{
                width: 40, height: 40, background: CLAIM.accent, color: '#000',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 16, fontWeight: 900,
              }}>{t.i}</div>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 9, color: CLAIM.textFaint, letterSpacing: '0.1em' }}>{t.l}</div>
            </div>
          );
        }
        return (
          <div key={t.k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '6px 0' }}>
            <div style={{ fontSize: 17, color: on ? CLAIM.accent : CLAIM.textDim }}>{t.i}</div>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 9, color: on ? CLAIM.accent : CLAIM.textFaint, letterSpacing: '0.1em' }}>{t.l}</div>
          </div>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Live activity
// ─────────────────────────────────────────────────────────────
function ClaimLive() {
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', display: 'flex', flexDirection: 'column', position: 'relative' }}>
        {/* Full-bleed map */}
        <div style={{ position: 'absolute', inset: 0 }}>
          <HexMap width={360} height={780} r={28} palette={CLAIM_OWNERS}
            ownership={makeOwnership({ centerCol: 6, centerRow: 6, claimRadius: 1.4 })}
            bg={CLAIM.bg} showStreets={true} />
          {/* live route trail */}
          <svg width="360" height="780" viewBox="0 0 360 780" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <defs>
              <linearGradient id="trail" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={CLAIM.accent} stopOpacity="0" />
                <stop offset="100%" stopColor={CLAIM.accent} stopOpacity="1" />
              </linearGradient>
            </defs>
            <path d="M 80 520 Q 120 400 220 380 Q 280 370 300 280" fill="none" stroke="url(#trail)" strokeWidth={5} strokeLinecap="round" />
            <circle cx="300" cy="280" r="9" fill={CLAIM.accent} />
            <circle cx="300" cy="280" r="20" fill="none" stroke={CLAIM.accent} strokeOpacity="0.4" strokeWidth="1.5">
              <animate attributeName="r" values="9;28;9" dur="2s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.9;0;0.9" dur="2s" repeatCount="indefinite" />
            </circle>
          </svg>
        </div>

        {/* Top status pill */}
        <div style={{ position: 'absolute', top: 56, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 6, zIndex: 5 }}>
          <CChip kind="accent">● REC</CChip>
          <CChip>HIGH-ACC GPS</CChip>
          <CChip kind="ghost">±3m</CChip>
        </div>

        {/* Bottom dashboard */}
        <div style={{ marginTop: 'auto', position: 'relative', zIndex: 5,
          background: 'linear-gradient(180deg, transparent 0%, rgba(11,15,13,0.85) 25%, ' + CLAIM.bg + ' 60%)',
          padding: '60px 18px 0',
        }}>
          {/* big timer */}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <div style={{ fontFamily: CLAIM.display, fontSize: 70, fontWeight: 900, letterSpacing: '-0.045em', lineHeight: 1, color: CLAIM.text }}>22:14</div>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 12, color: CLAIM.textDim, letterSpacing: '0.08em' }}>:38</div>
          </div>
          <div style={{ fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textFaint, letterSpacing: '0.1em', marginTop: -4 }}>ELAPSED</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', marginTop: 14, gap: 1, background: CLAIM.border }}>
            {[
              ['3.42', 'KM'],
              ['6:31', '/KM'],
              ['18', 'CELLS'],
            ].map(([v, l], i) => (
              <div key={i} style={{ background: CLAIM.bg, padding: '12px 4px', textAlign: 'left', paddingLeft: 14 }}>
                <div style={{ fontFamily: CLAIM.display, fontSize: 22, fontWeight: 800, letterSpacing: '-0.025em' }}>{v}</div>
                <div style={{ fontFamily: CLAIM.mono, fontSize: 9.5, color: CLAIM.textFaint, letterSpacing: '0.08em' }}>{l}</div>
              </div>
            ))}
          </div>

          {/* Loop status */}
          <div style={{ marginTop: 12, padding: '12px 14px', background: CLAIM.surface, border: `1px solid ${CLAIM.border}`, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ position: 'relative', width: 38, height: 38 }}>
              <svg width="38" height="38" viewBox="0 0 38 38">
                <circle cx="19" cy="19" r="16" fill="none" stroke={CLAIM.surface2} strokeWidth="3" />
                <circle cx="19" cy="19" r="16" fill="none" stroke={CLAIM.accent} strokeWidth="3"
                  strokeDasharray="100" strokeDashoffset="32" transform="rotate(-90 19 19)" strokeLinecap="round" />
              </svg>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Closing loop — 68%</div>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.05em', marginTop: 1 }}>270M to start point</div>
            </div>
            <CChip kind="accent">+18</CChip>
          </div>

          {/* Pause / stop */}
          <div style={{ display: 'flex', gap: 10, padding: '14px 0 22px' }}>
            <button style={{ flex: 1, background: CLAIM.surface, border: `1px solid ${CLAIM.border}`, color: CLAIM.text, padding: '14px 0', fontFamily: CLAIM.display, fontWeight: 700, letterSpacing: '0.05em' }}>PAUSE</button>
            <button style={{ flex: 1, background: CLAIM.danger, color: '#0B0F0D', border: 'none', padding: '14px 0', fontFamily: CLAIM.display, fontWeight: 900, letterSpacing: '0.05em' }}>HOLD TO STOP</button>
          </div>
        </div>
      </div>
    </IOSDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Post-run summary — the novel reveal
// ─────────────────────────────────────────────────────────────
function ClaimPostRun({ phase = 'reveal' }) {
  // phase: 'detect' | 'reveal' | 'tally' (interactive prototype uses this)
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
        {/* Map panel — top 55% */}
        <div style={{ height: '52%', position: 'relative', borderBottom: `1px solid ${CLAIM.border}` }}>
          <HexMap width={360} height={420} r={20} palette={CLAIM_OWNERS}
            ownership={(col, row) => {
              // pretend this run's loop covers a cluster — make it claimed
              if (col >= 4 && col <= 9 && row >= 4 && row <= 8 && Math.abs(col - 6.5) + Math.abs(row - 6) < 4.5) return 'you';
              return makeOwnership({ centerCol: 50, centerRow: 50, claimRadius: 0 })(col, row);
            }}
            bg={CLAIM.bg} showStreets={true} />
          {/* Loop path overlay */}
          <svg width="360" height="420" viewBox="0 0 360 420" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <path d="M 95 240 Q 80 160 160 130 Q 250 105 290 180 Q 305 270 220 295 Q 130 310 95 240 Z"
              fill="rgba(199,242,58,0.08)" stroke={CLAIM.accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="95" cy="240" r="6" fill={CLAIM.accent} stroke="#000" strokeWidth={2} />
            <circle cx="290" cy="180" r="5" fill={CLAIM.accent} opacity="0.5" />
            {/* highlighted cells with glow */}
          </svg>
          <div style={{ position: 'absolute', top: 56, left: 14, display: 'flex', gap: 6 }}>
            <CChip kind="accent">LOOP VERIFIED</CChip>
            <CChip>ANTI-CHEAT 0.97</CChip>
          </div>
          <div style={{ position: 'absolute', bottom: 12, left: 14, fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.1em' }}>
            BRKLN-N · {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}
          </div>
        </div>

        {/* Reveal panel */}
        <div style={{ flex: 1, padding: '16px 18px 22px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 18, height: 2, background: CLAIM.accent }} />
            <span style={{ fontFamily: CLAIM.mono, fontSize: 11, color: CLAIM.accent, letterSpacing: '0.1em' }}>CAPTURE</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
            <div style={{ fontFamily: CLAIM.display, fontSize: 80, fontWeight: 900, letterSpacing: '-0.05em', lineHeight: 0.9, color: CLAIM.accent }}>
              +42
            </div>
            <div style={{ fontFamily: CLAIM.display, fontSize: 22, fontWeight: 700, color: CLAIM.text, letterSpacing: '-0.02em' }}>CELLS</div>
          </div>
          <div style={{ marginTop: 4, fontFamily: CLAIM.mono, fontSize: 11, color: CLAIM.textDim, letterSpacing: '0.05em' }}>
            38 NEUTRAL · 4 RECAPTURED FROM <span style={{ color: '#FF5959' }}>M.RIVERS</span>
          </div>

          {/* metric line */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 16, gap: 1, background: CLAIM.border }}>
            {[
              ['5.24', 'KM'],
              ['33:18', 'TIME'],
              ['0.21', 'KM²'],
              ['+1,840', 'PTS'],
            ].map(([v, l], i) => (
              <div key={i} style={{ background: CLAIM.bg, padding: '10px 0 8px 10px' }}>
                <div style={{ fontFamily: CLAIM.display, fontSize: 16, fontWeight: 800, letterSpacing: '-0.02em' }}>{v}</div>
                <div style={{ fontFamily: CLAIM.mono, fontSize: 9, color: CLAIM.textFaint, letterSpacing: '0.08em' }}>{l}</div>
              </div>
            ))}
          </div>

          {/* avatars of who you defended against */}
          <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex' }}>
              {[['MR','#FF5959'],['JH','#59B4FF'],['AP','#FFC459']].map(([i, c], idx) => (
                <div key={i} style={{ marginLeft: idx === 0 ? 0 : -8, border: '2px solid ' + CLAIM.bg, borderRadius: '50%' }}>
                  <Avatar initials={i} color={c} size={26} dark />
                </div>
              ))}
            </div>
            <div style={{ flex: 1, fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textDim, letterSpacing: '0.05em' }}>
              3 RIVALS LOST GROUND
            </div>
            <CChip kind="ghost">RANK #3 ↑</CChip>
          </div>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 8 }}>
            <button style={{ background: CLAIM.surface, border: `1px solid ${CLAIM.border}`, color: CLAIM.text, padding: '14px 16px', fontFamily: CLAIM.mono, fontSize: 11, fontWeight: 600, letterSpacing: '0.08em' }}>SHARE</button>
            <button style={{ flex: 1, background: CLAIM.accent, color: '#000', border: 'none', padding: '14px 0', fontFamily: CLAIM.display, fontWeight: 900, fontSize: 14, letterSpacing: '0.06em', textTransform: 'uppercase' }}>VIEW ON MAP →</button>
          </div>
        </div>
      </div>
    </IOSDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Territory map (full screen)
// ─────────────────────────────────────────────────────────────
function ClaimMap({ withTooltip = true }) {
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0 }}>
          <HexMap width={360} height={780} r={26} palette={CLAIM_OWNERS}
            ownership={makeOwnership({ centerCol: 5, centerRow: 7, claimRadius: 2.4 })}
            bg={CLAIM.bg} showStreets={true} />
        </div>

        {/* Top control row */}
        <div style={{ position: 'absolute', top: 56, left: 14, right: 14, display: 'flex', gap: 6, zIndex: 5 }}>
          <CChip kind="ghost">⌖ BRKLN-N</CChip>
          <div style={{ flex: 1 }} />
          <CChip>ALL</CChip>
          <CChip kind="ghost">DECAY</CChip>
        </div>

        {/* Filter chips */}
        <div style={{ position: 'absolute', top: 100, left: 14, right: 14, display: 'flex', gap: 6, zIndex: 5, overflowX: 'auto' }}>
          <CChip kind="accent">YOURS</CChip>
          <CChip kind="ghost">RIVALS</CChip>
          <CChip kind="ghost">CONTESTED</CChip>
          <CChip kind="ghost">DECAYING</CChip>
        </div>

        {/* Avatar marker (hover state) */}
        {withTooltip && (
          <div style={{ position: 'absolute', left: 180, top: 360, zIndex: 6 }}>
            <Avatar initials="MR" color="#FF5959" size={28} dark />
            <div style={{
              position: 'absolute', left: 36, top: -8,
              background: CLAIM.surface, border: `1px solid ${CLAIM.border}`,
              padding: '8px 12px', minWidth: 160,
            }}>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.08em' }}>HOLDER</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 2 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>M. Rivers</span>
                <span style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.danger }}>#1</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textDim }}>
                <span>HELD 41h</span><span>DECAY 32%</span>
              </div>
            </div>
          </div>
        )}

        {/* Cell detail card pinned bottom */}
        <div style={{
          position: 'absolute', bottom: 88, left: 14, right: 14, zIndex: 5,
          background: CLAIM.surface, border: `1px solid ${CLAIM.border}`,
          padding: '14px 14px 12px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.1em' }}>CELL 8a2a1072b59ffff</div>
            <CChip kind="accent">YOURS</CChip>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
            <div style={{ fontFamily: CLAIM.display, fontSize: 28, fontWeight: 800, letterSpacing: '-0.025em' }}>Held 19h 42m</div>
          </div>
          <div style={{ display: 'flex', gap: 14, marginTop: 8, fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textDim }}>
            <span><span style={{ color: CLAIM.text }}>+82</span> PTS/12H</span>
            <span><span style={{ color: CLAIM.text }}>0.91</span> DECAY</span>
            <span><span style={{ color: CLAIM.text }}>4</span> CONTEST</span>
          </div>
        </div>

        <ClaimTabBar active="map" />
      </div>
    </IOSDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Profile
// ─────────────────────────────────────────────────────────────
function ClaimProfile() {
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header banner */}
        <div style={{ paddingTop: 50, paddingBottom: 14, position: 'relative', borderBottom: `1px solid ${CLAIM.border}` }}>
          <div style={{ position: 'absolute', inset: 0, opacity: 0.4 }}>
            <HexMap width={360} height={170} r={16} palette={CLAIM_OWNERS}
              ownership={makeOwnership({ centerCol: 11, centerRow: 5, claimRadius: 2 })}
              bg={CLAIM.bg} showStreets={false} />
          </div>
          <div style={{ position: 'relative', padding: '6px 18px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.1em' }}>PROFILE</span>
              <span style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.accent, letterSpacing: '0.1em' }}>EDIT</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 14 }}>
              <Avatar initials="KS" color={CLAIM.accent} size={64} />
              <div>
                <div style={{ fontFamily: CLAIM.display, fontSize: 26, fontWeight: 900, letterSpacing: '-0.03em' }}>Kira S.</div>
                <div style={{ fontFamily: CLAIM.mono, fontSize: 11, color: CLAIM.textDim, letterSpacing: '0.06em' }}>@kira · BRKLN-N</div>
              </div>
            </div>
          </div>
        </div>

        {/* Stat grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, background: CLAIM.border, marginTop: 0 }}>
          {[
            ['248',    'CELLS HELD',  CLAIM.accent],
            ['11,960', 'PTS · 7D',    CLAIM.text],
            ['62.1',   'KM · 7D',     CLAIM.text],
            ['8',      'ACTIVITIES',  CLAIM.text],
          ].map(([v, l, c], i) => (
            <div key={i} style={{ background: CLAIM.bg, padding: '14px 16px' }}>
              <div style={{ fontFamily: CLAIM.display, fontSize: 28, fontWeight: 800, letterSpacing: '-0.025em', color: c }}>{v}</div>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textFaint, letterSpacing: '0.1em', marginTop: 2 }}>{l}</div>
            </div>
          ))}
        </div>

        {/* Spark + leaderboard */}
        <div style={{ padding: '16px 18px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.1em' }}>HOLDING · 14D</div>
            <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.accent, letterSpacing: '0.08em' }}>+34%</div>
          </div>
          <div style={{ marginTop: 6 }}>
            <Sparkline values={[60, 70, 82, 76, 95, 110, 130, 122, 145, 178, 190, 205, 220, 248]} width={324} height={56} color={CLAIM.accent} fill="rgba(199,242,58,0.12)" />
          </div>
        </div>

        <div style={{ padding: '4px 18px 12px' }}>
          <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.1em', marginBottom: 10 }}>LEADERBOARD · DAILY</div>
          {SAMPLE_LEADERS_DAILY.slice(0, 4).map(l => (
            <div key={l.rank} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0',
              borderTop: l.rank === 1 ? 'none' : `1px solid ${CLAIM.border}`,
              background: l.you ? CLAIM.accentDim : 'transparent',
              marginLeft: l.you ? -18 : 0, marginRight: l.you ? -18 : 0, paddingLeft: l.you ? 18 : 0, paddingRight: l.you ? 18 : 0,
            }}>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 12, color: CLAIM.textDim, width: 22, letterSpacing: '0.05em' }}>{String(l.rank).padStart(2, '0')}</div>
              <Avatar initials={l.initials} color={l.color} size={24} dark />
              <div style={{ flex: 1, fontSize: 13, fontWeight: l.you ? 700 : 500 }}>{l.name}</div>
              <div style={{ fontFamily: CLAIM.display, fontSize: 13, fontWeight: 700 }}>{l.pts.toLocaleString()}</div>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: l.change.startsWith('+') ? CLAIM.accent : CLAIM.danger, width: 30, textAlign: 'right' }}>{l.change}</div>
            </div>
          ))}
        </div>

        <ClaimTabBar active="me" />
      </div>
    </IOSDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Settings — incl. privacy zones
// ─────────────────────────────────────────────────────────────
function ClaimSettings() {
  return (
    <IOSDevice dark width={360} height={780}>
      <div style={{ background: CLAIM.bg, color: CLAIM.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '54px 18px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontFamily: CLAIM.display, fontSize: 28, fontWeight: 900, letterSpacing: '-0.03em' }}>SETTINGS</div>
          <CChip kind="ghost">DONE</CChip>
        </div>

        {/* TRACKING profile */}
        <SectionLabel>TRACKING PROFILE</SectionLabel>
        <div style={{ margin: '0 14px', display: 'flex', gap: 1, background: CLAIM.border, padding: 1 }}>
          {[
            ['BATTERY', 'SAVER',   false],
            ['BALANCED','DEFAULT', false],
            ['HIGH',    'ACCURACY',true],
          ].map(([t, sub, on]) => (
            <div key={t} style={{ flex: 1, background: on ? CLAIM.accent : CLAIM.surface, color: on ? '#000' : CLAIM.text, padding: '12px 8px', textAlign: 'center' }}>
              <div style={{ fontFamily: CLAIM.display, fontWeight: 800, fontSize: 13, letterSpacing: '0.02em' }}>{t}</div>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 9, opacity: 0.7, letterSpacing: '0.08em' }}>{sub}</div>
            </div>
          ))}
        </div>

        {/* Privacy zones */}
        <SectionLabel>PRIVACY ZONES · 2 ACTIVE</SectionLabel>
        <div style={{ margin: '0 14px' }}>
          {[
            ['HOME',  '120m radius', '40.732, -73.997', true],
            ['WORK',  '85m radius',  '40.756, -73.985', true],
          ].map(([name, r, coord, on], i) => (
            <div key={name} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '14px 14px',
              background: CLAIM.surface, borderTop: i === 0 ? `1px solid ${CLAIM.border}` : 'none', borderBottom: `1px solid ${CLAIM.border}`,
            }}>
              <div style={{ width: 30, height: 30, background: CLAIM.accentDim, border: `1px solid ${CLAIM.accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ClaimMark size={20} stroke={2} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: CLAIM.display, fontSize: 14, fontWeight: 700, letterSpacing: '0.02em' }}>{name}</div>
                <div style={{ fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.05em' }}>{r} · {coord}</div>
              </div>
              <div style={{ width: 36, height: 20, background: on ? CLAIM.accent : CLAIM.surface2, position: 'relative', borderRadius: 10 }}>
                <div style={{ position: 'absolute', top: 2, left: on ? 18 : 2, width: 16, height: 16, background: on ? '#000' : CLAIM.text, borderRadius: '50%' }} />
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, border: `1px dashed ${CLAIM.border}`, marginTop: 8, color: CLAIM.textDim, fontFamily: CLAIM.mono, fontSize: 11, letterSpacing: '0.08em' }}>
            <span style={{ color: CLAIM.accent, fontSize: 14 }}>+</span> ADD ZONE
          </div>
        </div>

        {/* Account */}
        <SectionLabel>ACCOUNT</SectionLabel>
        <div style={{ margin: '0 14px', background: CLAIM.surface }}>
          {[
            ['Profile',           'kira@runclaim.app'],
            ['Change password',   ''],
            ['Diagnostics',       'BETA'],
            ['Sign out',          ''],
          ].map(([l, r], i) => (
            <div key={l} style={{
              display: 'flex', alignItems: 'center', padding: '13px 16px',
              borderTop: i === 0 ? 'none' : `1px solid ${CLAIM.border}`,
            }}>
              <div style={{ flex: 1, fontSize: 14 }}>{l}</div>
              <div style={{ fontFamily: CLAIM.mono, fontSize: 10.5, color: CLAIM.textDim, letterSpacing: '0.06em' }}>{r}</div>
              <span style={{ color: CLAIM.textFaint, marginLeft: 8 }}>→</span>
            </div>
          ))}
        </div>

        <div style={{ padding: '20px 18px', fontFamily: CLAIM.mono, fontSize: 9.5, color: CLAIM.textFaint, letterSpacing: '0.08em' }}>
          RUN·CLAIM v0.12.0 · API up · LAST SYNC 6s
        </div>
      </div>
    </IOSDevice>
  );
}

function SectionLabel({ children }) {
  return (
    <div style={{ padding: '20px 20px 8px', fontFamily: CLAIM.mono, fontSize: 10, color: CLAIM.textDim, letterSpacing: '0.12em' }}>{children}</div>
  );
}

Object.assign(window, {
  ClaimBrand, ClaimOnboarding, ClaimAuth, ClaimHome, ClaimLive,
  ClaimPostRun, ClaimMap, ClaimProfile, ClaimSettings,
  CLAIM, ClaimMark, CChip, CField, ClaimTabBar, IcoBtn, SectionLabel,
});
