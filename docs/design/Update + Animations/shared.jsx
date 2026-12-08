// shared.jsx — RunClaim shared components
// Hex grid map, avatars, sparklines, sample data.

// ─────────────────────────────────────────────────────────────
// Colors — owner palettes per direction
// ─────────────────────────────────────────────────────────────
const CLAIM_OWNERS = {
  you:    { fill: 'rgba(199,242,58,0.42)',  stroke: 'rgba(199,242,58,1)',   chip: '#C7F23A', label: 'YOU' },
  rivalA: { fill: 'rgba(255,89,89,0.32)',   stroke: 'rgba(255,89,89,0.95)', chip: '#FF5959', label: 'M.RIVERS' },
  rivalB: { fill: 'rgba(89,180,255,0.32)',  stroke: 'rgba(89,180,255,0.95)',chip: '#59B4FF', label: 'J.HU' },
  rivalC: { fill: 'rgba(255,196,89,0.32)',  stroke: 'rgba(255,196,89,0.95)',chip: '#FFC459', label: 'A.PARK' },
  rivalD: { fill: 'rgba(180,120,255,0.30)', stroke: 'rgba(180,120,255,0.9)',chip: '#B478FF', label: 'D.OKAFOR' },
  neutral:{ fill: 'rgba(255,255,255,0.025)',stroke: 'rgba(255,255,255,0.06)',chip: '#444', label: '—' },
};

const LOOP_OWNERS = {
  you:    { fill: 'rgba(255,62,165,0.40)',  stroke: 'rgba(255,62,165,1)',   chip: '#FF3EA5', label: 'YOU' },
  rivalA: { fill: 'rgba(124,91,255,0.34)',  stroke: 'rgba(124,91,255,1)',   chip: '#7C5BFF', label: 'KAI' },
  rivalB: { fill: 'rgba(64,224,208,0.32)',  stroke: 'rgba(64,224,208,1)',   chip: '#40E0D0', label: 'NORA' },
  rivalC: { fill: 'rgba(255,176,46,0.30)',  stroke: 'rgba(255,176,46,1)',   chip: '#FFB02E', label: 'LEO' },
  rivalD: { fill: 'rgba(120,255,150,0.28)', stroke: 'rgba(120,255,150,1)',  chip: '#78FF96', label: 'SAGE' },
  neutral:{ fill: 'rgba(255,255,255,0.02)', stroke: 'rgba(255,255,255,0.05)',chip: '#333', label: '—' },
};

// ─────────────────────────────────────────────────────────────
// Flat-top hex grid generator
// ─────────────────────────────────────────────────────────────
function flatHex(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function pointyHex(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

// Build a list of hex cells covering a viewBox
function buildHexGrid({ width, height, r = 22, pointy = false }) {
  const cells = [];
  if (pointy) {
    const w = Math.sqrt(3) * r;
    const h = 1.5 * r;
    const rows = Math.ceil(height / h) + 2;
    const cols = Math.ceil(width / w) + 2;
    for (let row = -1; row < rows; row++) {
      for (let col = -1; col < cols; col++) {
        const cx = col * w + (row % 2 === 0 ? 0 : w / 2);
        const cy = row * h;
        cells.push({ cx, cy, row, col, r, pointy: true, points: pointyHex(cx, cy, r) });
      }
    }
  } else {
    const w = 1.5 * r;
    const h = Math.sqrt(3) * r;
    const cols = Math.ceil(width / w) + 2;
    const rows = Math.ceil(height / h) + 2;
    for (let col = -1; col < cols; col++) {
      for (let row = -1; row < rows; row++) {
        const cx = col * w;
        const cy = row * h + (col % 2 === 0 ? 0 : h / 2);
        cells.push({ cx, cy, row, col, r, pointy: false, points: flatHex(cx, cy, r) });
      }
    }
  }
  return cells;
}

// ─────────────────────────────────────────────────────────────
// Pseudo-random street/blob backdrop
// ─────────────────────────────────────────────────────────────
function StreetBackdrop({ tone = '#1a1f1c', accentTone = '#0d100e', width = 400, height = 600 }) {
  // pseudo-noise streets — deterministic
  const lines = [];
  const seed = (n) => Math.sin(n * 12.9898) * 43758.5453 % 1;
  for (let i = 0; i < 14; i++) {
    const y = (i / 14) * height + (seed(i) * 40 - 20);
    const sway = seed(i + 30) * 30;
    lines.push(<path key={'h' + i} d={`M-20 ${y} Q ${width / 2} ${y + sway} ${width + 20} ${y - sway}`} stroke="rgba(255,255,255,0.04)" strokeWidth={0.6} fill="none" />);
  }
  for (let i = 0; i < 10; i++) {
    const x = (i / 10) * width + (seed(i + 70) * 40 - 20);
    const sway = seed(i + 100) * 30;
    lines.push(<path key={'v' + i} d={`M${x} -20 Q ${x + sway} ${height / 2} ${x - sway} ${height + 20}`} stroke="rgba(255,255,255,0.035)" strokeWidth={0.5} fill="none" />);
  }
  // a couple of "main roads"
  lines.push(<path key="r1" d={`M-10 ${height * 0.42} Q ${width * 0.4} ${height * 0.5} ${width * 0.7} ${height * 0.32} T ${width + 10} ${height * 0.28}`} stroke="rgba(255,255,255,0.09)" strokeWidth={1.4} fill="none" />);
  lines.push(<path key="r2" d={`M${width * 0.18} -10 Q ${width * 0.3} ${height * 0.45} ${width * 0.55} ${height * 0.62} T ${width * 0.85} ${height + 10}`} stroke="rgba(255,255,255,0.09)" strokeWidth={1.4} fill="none" />);
  return (
    <g>
      <rect width={width} height={height} fill={tone} />
      <rect width={width} height={height} fill={`url(#vignette-${tone.replace('#','')})`} />
      {lines}
    </g>
  );
}

// ─────────────────────────────────────────────────────────────
// HexMap — the centerpiece visual
//  ownership: function(col,row) → owner key
// ─────────────────────────────────────────────────────────────
function HexMap({
  width = 400, height = 600, r = 22, pointy = false,
  palette = CLAIM_OWNERS, ownership, route, highlight = [],
  bg = '#0c100e', showStreets = true, glowKey = 'you',
}) {
  const cells = React.useMemo(() => buildHexGrid({ width, height, r, pointy }), [width, height, r, pointy]);

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: 'block' }}>
      <defs>
        <radialGradient id={`vignette-${bg.replace('#','')}`} cx="50%" cy="55%" r="75%">
          <stop offset="0%" stopColor="rgba(0,0,0,0)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.55)" />
        </radialGradient>
        <filter id="hex-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      {showStreets && <StreetBackdrop tone={bg} width={width} height={height} />}
      {!showStreets && <rect width={width} height={height} fill={bg} />}

      {/* cells */}
      <g>
        {cells.map((c, i) => {
          const key = ownership ? ownership(c.col, c.row) : 'neutral';
          const o = palette[key] || palette.neutral;
          const isGlow = key === glowKey;
          return (
            <polygon key={i} points={c.points} fill={o.fill} stroke={o.stroke} strokeWidth={key === 'neutral' ? 0.5 : 1}
              filter={isGlow ? 'url(#hex-glow)' : undefined} />
          );
        })}
      </g>

      {/* highlighted just-captured cells */}
      {highlight.map((h, i) => (
        <polygon key={'hl' + i} points={pointy ? pointyHex(h.cx, h.cy, r * 1.0) : flatHex(h.cx, h.cy, r * 1.0)}
          fill="none" stroke={palette[glowKey].stroke} strokeWidth={2.5} filter="url(#hex-glow)">
          <animate attributeName="opacity" values="1;0.35;1" dur="1.6s" repeatCount="indefinite" />
        </polygon>
      ))}

      {/* route polyline */}
      {route && (
        <g>
          <path d={route} fill="none" stroke={palette[glowKey].stroke} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"
            opacity={0.95} filter="url(#hex-glow)" />
          <path d={route} fill="none" stroke="#fff" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
        </g>
      )}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────
// Avatar — initials disc
// ─────────────────────────────────────────────────────────────
function Avatar({ initials = 'YK', color = '#C7F23A', size = 22, dark = false }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: color, color: dark ? '#fff' : '#000',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'Inter Tight, sans-serif', fontWeight: 800,
      fontSize: size * 0.42, letterSpacing: '-0.02em',
      flexShrink: 0,
    }}>{initials}</div>
  );
}

// ─────────────────────────────────────────────────────────────
// Sparkline / area-chart for stats
// ─────────────────────────────────────────────────────────────
function Sparkline({ values = [4, 6, 5, 8, 7, 9, 12, 10, 14, 13, 16, 18], width = 200, height = 60, color = '#C7F23A', fill = 'rgba(199,242,58,0.15)' }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const stepX = width / (values.length - 1);
  const pts = values.map((v, i) => [i * stepX, height - ((v - min) / range) * (height - 8) - 4]);
  const line = pts.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <path d={area} fill={fill} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => i === pts.length - 1 && (
        <circle key={i} cx={p[0]} cy={p[1]} r={3.2} fill={color} stroke="#000" strokeWidth={1.5} />
      ))}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────
// Mock data
// ─────────────────────────────────────────────────────────────
const SAMPLE_LEADERS_DAILY = [
  { rank: 1, name: 'M. Rivers',  pts: 14820, change: '+12', initials: 'MR', color: '#FF5959' },
  { rank: 2, name: 'J. Hu',      pts: 12480, change: '+4',  initials: 'JH', color: '#59B4FF' },
  { rank: 3, name: 'You',        pts: 11960, change: '+18', initials: 'YK', color: '#C7F23A', you: true },
  { rank: 4, name: 'A. Park',    pts: 10210, change: '-2',  initials: 'AP', color: '#FFC459' },
  { rank: 5, name: 'D. Okafor',  pts:  9870, change: '+1',  initials: 'DO', color: '#B478FF' },
  { rank: 6, name: 'S. Lindgren',pts:  9420, change: '-5',  initials: 'SL', color: '#78FF96' },
];

const RECENT_ACTIVITIES = [
  { id: 1, label: 'Morning loop',     when: 'Today · 7:14a',   km: '5.2',  cells: 38, status: 'verified' },
  { id: 2, label: 'Riverside run',    when: 'Yesterday · 6:02p',km: '8.7', cells: 64, status: 'verified' },
  { id: 3, label: 'Lunch walk',       when: 'Mon · 12:48p',     km: '2.4', cells: 11, status: 'flagged' },
  { id: 4, label: 'Cedar Park loop',  when: 'Sun · 6:55a',      km: '7.1', cells: 52, status: 'verified' },
];

// ─────────────────────────────────────────────────────────────
// Ownership functions used by both directions for visual consistency
// ─────────────────────────────────────────────────────────────
function makeOwnership({ centerCol = 8, centerRow = 8, claimRadius = 4 }) {
  // deterministic hash
  const h = (c, r) => Math.abs(Math.sin(c * 17.7 + r * 31.3) * 9999) % 1;
  return (col, row) => {
    const dc = col - centerCol, dr = row - centerRow;
    const d = Math.sqrt(dc * dc + dr * dr);
    if (d < claimRadius) return 'you';
    const v = h(col, row);
    if (v < 0.06) return 'neutral';
    if (v < 0.22) return 'rivalA';
    if (v < 0.38) return 'rivalB';
    if (v < 0.50) return 'rivalC';
    if (v < 0.60) return 'rivalD';
    return 'neutral';
  };
}

Object.assign(window, {
  HexMap, Avatar, Sparkline, StreetBackdrop,
  flatHex, pointyHex, buildHexGrid, makeOwnership,
  CLAIM_OWNERS, LOOP_OWNERS,
  SAMPLE_LEADERS_DAILY, RECENT_ACTIVITIES,
});
