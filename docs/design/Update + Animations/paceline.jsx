// paceline.jsx — Direction B: PACELINE — athletic, scoreboard, sport-competitive
// Brand · Onboarding · Auth · Home · Live · Post-run (loop / open) · Map · Profile · Settings

const PACE = {
  bg:        '#0B0D12',
  surface:   '#15181F',
  surface2:  '#1D2230',
  border:    'rgba(255,255,255,0.07)',
  borderHi:  'rgba(255,255,255,0.14)',
  text:      '#F5F2EE',
  textDim:   'rgba(245,242,238,0.62)',
  textFaint: 'rgba(245,242,238,0.32)',
  orange:    '#FF6B1A',
  pink:      '#FF3EA5',
  violet:    '#7C5BFF',
  yellow:    '#FFD93D',
  teal:      '#3DD68C',
  danger:    '#FF4D4D',
  display:   "'Inter Tight', -apple-system, system-ui, sans-serif",
  mono:      "'JetBrains Mono', ui-monospace, monospace",
};

const PACE_OWNERS = {
  you:     { fill: 'rgba(255,107,26,0.40)',  stroke: 'rgba(255,107,26,1)',   chip: '#FF6B1A', label: 'YOU' },
  rivalA:  { fill: 'rgba(255,62,165,0.32)',  stroke: 'rgba(255,62,165,1)',   chip: '#FF3EA5', label: 'KAI' },
  rivalB:  { fill: 'rgba(124,91,255,0.30)',  stroke: 'rgba(124,91,255,1)',   chip: '#7C5BFF', label: 'NORA' },
  rivalC:  { fill: 'rgba(255,217,61,0.28)',  stroke: 'rgba(255,217,61,1)',   chip: '#FFD93D', label: 'LEO' },
  rivalD:  { fill: 'rgba(61,214,140,0.28)',  stroke: 'rgba(61,214,140,1)',   chip: '#3DD68C', label: 'SAGE' },
  neutral: { fill: 'rgba(255,255,255,0.02)', stroke: 'rgba(255,255,255,0.05)',chip: '#333', label: '—' },
};

// ─────────────────────────────────────────────────────────────
// Brand mark — 4 stacked pace bars (a paceline of runners)
// ─────────────────────────────────────────────────────────────
function PaceMark({ size = 56, fg = '#FF6B1A', bg = '#0B0D12' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56">
      <rect width="56" height="56" rx="10" fill={fg} />
      {/* 4 forward-leaning bars */}
      {[0, 1, 2, 3].map(i => (
        <rect key={i} x={10 + i * 5.5} y={18 - i * 1.5} width="6" height={20 + i * 3} rx="1.5"
          fill={bg} transform={`skewX(-18)`} style={{ transformOrigin: 'center' }} />
      ))}
      {/* speed slash */}
      <rect x="42" y="20" width="3" height="22" rx="1.5" fill={bg} transform="skewX(-18)" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────
// Sport chip
// ─────────────────────────────────────────────────────────────
function PChip({ children, kind = 'default', size = 'md' }) {
  const palette = {
    default: { bg: PACE.surface2,             fg: PACE.text,    bd: PACE.border },
    orange:  { bg: PACE.orange,               fg: '#0B0D12',    bd: 'transparent' },
    pink:    { bg: 'rgba(255,62,165,0.16)',   fg: PACE.pink,    bd: 'rgba(255,62,165,0.4)' },
    violet:  { bg: 'rgba(124,91,255,0.18)',   fg: PACE.violet,  bd: 'rgba(124,91,255,0.4)' },
    yellow:  { bg: PACE.yellow,               fg: '#0B0D12',    bd: 'transparent' },
    teal:    { bg: 'rgba(61,214,140,0.16)',   fg: PACE.teal,    bd: 'rgba(61,214,140,0.4)' },
    ghost:   { bg: 'transparent',             fg: PACE.textDim, bd: PACE.border },
    danger:  { bg: 'rgba(255,77,77,0.14)',    fg: PACE.danger,  bd: 'rgba(255,77,77,0.4)' },
  }[kind];
  const pad = size === 'sm' ? '3px 8px' : '5px 10px';
  const fs  = size === 'sm' ? 10 : 11;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: pad, borderRadius: 6,
      fontFamily: PACE.mono, fontSize: fs, fontWeight: 700,
      letterSpacing: '0.06em', textTransform: 'uppercase',
      background: palette.bg, color: palette.fg,
      border: `1px solid ${palette.bd}`,
    }}>{children}</span>
  );
}

// Jersey-style number
function Jersey({ children, size = 64, color = '#F5F2EE', italic = true }) {
  return (
    <span style={{
      fontFamily: PACE.display, fontWeight: 900, fontStyle: italic ? 'italic' : 'normal',
      fontSize: size, letterSpacing: '-0.045em', lineHeight: 0.88,
      color, fontVariantNumeric: 'tabular-nums', display: 'inline-block',
    }}>{children}</span>
  );
}

// Tilted divider chevron used as visual rhythm
function PaceChevron({ color = '#FF6B1A', width = 16, height = 14 }) {
  return (
    <svg width={width} height={height} viewBox="0 0 16 14">
      <path d="M2 2 L 8 12 L 14 2" stroke={color} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────
// Activity-type tile
// ─────────────────────────────────────────────────────────────
function PaceActTile({ icon, label, sub, active = false }) {
  const glyphs = {
    loop: (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
        <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
        <circle cx="6" cy="11" r="1.6" fill="currentColor" />
      </svg>
    ),
    back: (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
        <path d="M3 8 H 19 M3 14 H 19" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M16 5 L 19 8 L 16 11" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6 11 L 3 14 L 6 17" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    free: (
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
        <path d="M3 17 Q 7 4 11 11 T 19 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx="3" cy="17" r="1.4" fill="currentColor" />
        <circle cx="19" cy="5" r="1.4" fill="currentColor" />
      </svg>
    ),
  };
  return (
    <div style={{
      flex: 1, padding: '12px 10px', borderRadius: 12,
      background: active ? 'rgba(255,107,26,0.12)' : 'rgba(255,255,255,0.03)',
      border: `1px solid ${active ? 'rgba(255,107,26,0.55)' : PACE.border}`,
      display: 'flex', flexDirection: 'column', gap: 6,
      color: active ? PACE.orange : PACE.text,
    }}>
      <div>{glyphs[icon]}</div>
      <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 13, color: PACE.text }}>{label}</div>
      <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{sub}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Tab bar + tiny icon button
// ─────────────────────────────────────────────────────────────
function PaceTabBar({ active = 'home' }) {
  const tabs = [
    { k: 'home',  l: 'Home' },
    { k: 'map',   l: 'Map' },
    { k: 'run',   l: 'Run', primary: true },
    { k: 'board', l: 'Board' },
    { k: 'me',    l: 'Me' },
  ];
  return (
    <div style={{
      borderTop: `1px solid ${PACE.border}`, background: PACE.bg,
      display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', padding: '8px 8px 14px',
    }}>
      {tabs.map(t => {
        const on = t.k === active;
        if (t.primary) {
          return (
            <div key={t.k} style={{ display: 'flex', justifyContent: 'center', position: 'relative' }}>
              <div style={{
                width: 52, height: 52, borderRadius: 14, background: PACE.orange,
                marginTop: -18, display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: `0 8px 20px rgba(255,107,26,0.40)`, color: '#0B0D12',
                fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 19, letterSpacing: '-0.04em',
              }}>RUN</div>
            </div>
          );
        }
        return (
          <div key={t.k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '8px 0' }}>
            <div style={{ width: 6, height: 6, borderRadius: 1, background: on ? PACE.orange : 'transparent' }} />
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: on ? PACE.text : PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: on ? 700 : 500 }}>{t.l}</div>
          </div>
        );
      })}
    </div>
  );
}

function PIcoBtn({ children }) {
  return (
    <div style={{
      width: 38, height: 38, borderRadius: 10,
      background: PACE.surface, border: `1px solid ${PACE.border}`,
      display: 'flex', alignItems: 'center', justifyContent: 'center', color: PACE.text, fontSize: 16,
    }}>{children}</div>
  );
}

function PField({ label, value, trailing }) {
  return (
    <div style={{
      background: PACE.surface, border: `1px solid ${PACE.border}`, borderRadius: 12,
      padding: '12px 16px',
    }}>
      <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 3 }}>
        <span style={{ flex: 1, fontSize: 15, color: PACE.text }}>{value}</span>
        {trailing && <span style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.orange, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{trailing}</span>}
      </div>
    </div>
  );
}

Object.assign(window, {
  PACE, PACE_OWNERS,
  PaceMark, PChip, Jersey, PaceChevron,
  PaceActTile, PaceTabBar, PIcoBtn, PField,
});
