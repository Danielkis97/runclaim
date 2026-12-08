// paceline-anim.jsx — Animation primitives and reusable fun bits
// Mascot runner, Counter, Confetti, Sparkles, Speed lines, Capture sweep, Achievement burst

// ─────────────────────────────────────────────────────────────
// useCounter — eased count-up
// ─────────────────────────────────────────────────────────────
function useCounter(target, { duration = 1200, deps = [], delay = 0, prefix = '', suffix = '', easing = 'expoOut' } = {}) {
  const [val, setVal] = React.useState(0);
  React.useEffect(() => {
    let start = null;
    let raf = null;
    let timer = setTimeout(() => {
      const tick = (ts) => {
        if (!start) start = ts;
        const t = Math.min(1, (ts - start) / duration);
        const eased = easing === 'expoOut' ? (1 - Math.pow(1 - t, 4)) : t;
        setVal(target * eased);
        if (t < 1) raf = requestAnimationFrame(tick);
        else setVal(target);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, deps); // eslint-disable-line
  return val;
}

function CounterText({ to, format = (n) => Math.round(n).toLocaleString(), style, deps = [], duration = 1200, delay = 0 }) {
  const v = useCounter(to, { duration, deps, delay });
  return <span style={{ fontVariantNumeric: 'tabular-nums', ...style }}>{format(v)}</span>;
}

// ─────────────────────────────────────────────────────────────
// Running Mascot — a small SVG runner that loops across a region
// ─────────────────────────────────────────────────────────────
function RunningMascot({ color = PACE.orange, size = 36, style }) {
  // Two-frame stride toggled by CSS animation
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={style}>
      <defs>
        <style>{`
          @keyframes pace-stride { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-2px) } }
          @keyframes pace-leg-a { 0%,100% { transform: rotate(-20deg) } 50% { transform: rotate(35deg) } }
          @keyframes pace-leg-b { 0%,100% { transform: rotate(35deg) } 50% { transform: rotate(-20deg) } }
          @keyframes pace-arm-a { 0%,100% { transform: rotate(35deg) } 50% { transform: rotate(-30deg) } }
          @keyframes pace-arm-b { 0%,100% { transform: rotate(-30deg) } 50% { transform: rotate(35deg) } }
        `}</style>
      </defs>
      <g style={{ animation: 'pace-stride 0.45s linear infinite', transformOrigin: '16px 16px' }}>
        {/* head */}
        <circle cx="20" cy="6" r="3" fill={color} />
        {/* body */}
        <rect x="14" y="9" width="3" height="9" rx="1.5" fill={color} transform="rotate(15 15.5 13.5)" />
        {/* back arm */}
        <rect x="11" y="11" width="2.5" height="7" rx="1.25" fill={color}
          style={{ transformOrigin: '12px 11.5px', animation: 'pace-arm-b 0.45s linear infinite' }} />
        {/* front arm */}
        <rect x="17" y="11" width="2.5" height="7" rx="1.25" fill={color}
          style={{ transformOrigin: '18px 11.5px', animation: 'pace-arm-a 0.45s linear infinite' }} />
        {/* back leg */}
        <rect x="12" y="18" width="2.5" height="8" rx="1.25" fill={color}
          style={{ transformOrigin: '13px 18.5px', animation: 'pace-leg-b 0.45s linear infinite' }} />
        {/* front leg */}
        <rect x="16" y="18" width="2.5" height="8" rx="1.25" fill={color}
          style={{ transformOrigin: '17px 18.5px', animation: 'pace-leg-a 0.45s linear infinite' }} />
      </g>
    </svg>
  );
}

// Mascot that crosses a container horizontally
function MascotCrossing({ color = PACE.orange, size = 32, durationSec = 7, top = 'auto', bottom = 8, opacity = 0.55 }) {
  const id = React.useId().replace(/:/g, 'x');
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, bottom, height: size, pointerEvents: 'none', opacity, overflow: 'hidden' }}>
      <style>{`
        @keyframes pace-cross-${id} { 0% { transform: translateX(-50px) } 100% { transform: translateX(420px) } }
      `}</style>
      <div style={{ animation: `pace-cross-${id} ${durationSec}s linear infinite` }}>
        <RunningMascot color={color} size={size} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Confetti — bursts colored particles
// ─────────────────────────────────────────────────────────────
function Confetti({ count = 60, originX = 50, originY = 30, colors = [PACE.orange, PACE.yellow, PACE.pink, PACE.violet, PACE.teal], duration = 1800, deps = [] }) {
  const id = React.useId().replace(/:/g, 'x');
  const pieces = React.useMemo(() => {
    return new Array(count).fill(0).map((_, i) => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const speed = 80 + Math.random() * 180;
      const dx = Math.cos(angle) * speed;
      const dy = Math.sin(angle) * speed;
      const fall = 220 + Math.random() * 180;
      const color = colors[i % colors.length];
      const size = 4 + Math.random() * 5;
      const spin = (Math.random() - 0.5) * 720;
      const dur = duration * (0.7 + Math.random() * 0.6);
      const delay = Math.random() * 100;
      return { dx, dy, fall, color, size, spin, dur, delay, i };
    });
  }, [...deps, count]);

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }} key={deps.join('-')}>
      <style>{pieces.map(p => `
        @keyframes confetti-${id}-${p.i} {
          0% { transform: translate(0,0) rotate(0deg); opacity: 1 }
          70% { opacity: 1 }
          100% { transform: translate(${p.dx}px, ${p.dy + p.fall}px) rotate(${p.spin}deg); opacity: 0 }
        }
      `).join('\n')}</style>
      {pieces.map(p => (
        <div key={p.i} style={{
          position: 'absolute', left: `${originX}%`, top: `${originY}%`,
          width: p.size, height: p.size * 0.45,
          background: p.color, borderRadius: 1,
          animation: `confetti-${id}-${p.i} ${p.dur}ms cubic-bezier(.16,.84,.4,1) ${p.delay}ms forwards`,
        }} />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Sparkles — twinkling dots that fade in/out
// ─────────────────────────────────────────────────────────────
function Sparkles({ count = 14, color = PACE.yellow, area = { w: 320, h: 200 }, sizeRange = [2, 5] }) {
  const id = React.useId().replace(/:/g, 'x');
  const dots = React.useMemo(() => new Array(count).fill(0).map((_, i) => ({
    x: Math.random() * area.w,
    y: Math.random() * area.h,
    size: sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]),
    delay: Math.random() * 2000,
    i,
  })), [count, area.w, area.h]);
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${area.w} ${area.h}`} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} preserveAspectRatio="none">
      <style>{`@keyframes sparkle-${id} { 0%,100% { opacity:0; transform: scale(0.4) } 50% { opacity:1; transform: scale(1) } }`}</style>
      {dots.map(d => (
        <g key={d.i} transform={`translate(${d.x} ${d.y})`} style={{ transformOrigin: 'center', animation: `sparkle-${id} 2.4s ease-in-out ${d.delay}ms infinite` }}>
          <path d={`M0 -${d.size} L${d.size * 0.35} -${d.size * 0.35} L${d.size} 0 L${d.size * 0.35} ${d.size * 0.35} L0 ${d.size} L-${d.size * 0.35} ${d.size * 0.35} L-${d.size} 0 L-${d.size * 0.35} -${d.size * 0.35} Z`} fill={color} />
        </g>
      ))}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────
// Pulse Ring — expanding ring (use absolute positioning)
// ─────────────────────────────────────────────────────────────
function PulseRing({ size = 80, color = PACE.orange, durationSec = 1.6, style }) {
  const id = React.useId().replace(/:/g, 'x');
  return (
    <div style={{ position: 'absolute', width: size, height: size, ...style, pointerEvents: 'none' }}>
      <style>{`
        @keyframes pulse-${id} { 0% { transform: scale(0.3); opacity: 0.9 } 100% { transform: scale(1.6); opacity: 0 } }
      `}</style>
      {[0, 0.4, 0.8].map((d, i) => (
        <div key={i} style={{
          position: 'absolute', inset: 0, borderRadius: '50%',
          border: `2px solid ${color}`,
          animation: `pulse-${id} ${durationSec}s ease-out ${d}s infinite`,
        }} />
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// SpeedLines — diagonal streaks zooming past
// ─────────────────────────────────────────────────────────────
function SpeedLines({ color = PACE.orange, count = 14 }) {
  const id = React.useId().replace(/:/g, 'x');
  const lines = React.useMemo(() => new Array(count).fill(0).map((_, i) => ({
    y: Math.random() * 100,
    len: 30 + Math.random() * 90,
    speed: 0.7 + Math.random() * 1.1,
    delay: Math.random() * 1.5,
    op: 0.15 + Math.random() * 0.35,
    i,
  })), [count]);
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      <style>{`@keyframes speedline-${id} { 0% { transform: translateX(120%); opacity:0 } 10% { opacity:1 } 90% { opacity:1 } 100% { transform: translateX(-220%); opacity:0 } }`}</style>
      {lines.map(l => (
        <div key={l.i} style={{
          position: 'absolute', top: `${l.y}%`, left: 0, right: 0, height: 1.6,
          opacity: l.op,
        }}>
          <div style={{
            width: l.len, height: '100%', background: `linear-gradient(90deg, transparent, ${color}, transparent)`,
            animation: `speedline-${id} ${l.speed}s linear ${l.delay}s infinite`,
          }} />
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Capture Sweep — hex cells fill in cascade
// ─────────────────────────────────────────────────────────────
function CaptureSweepOverlay({ width = 320, height = 200, count = 12, color = PACE.orange, durationSec = 2, infinite = true }) {
  const id = React.useId().replace(/:/g, 'x');
  const cells = React.useMemo(() => {
    // pseudo-cluster hex positions
    const arr = [];
    let idx = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        const dx = Math.abs(c - 2);
        const dy = Math.abs(r - 1.5);
        if (Math.hypot(dx, dy) > 2.6) continue;
        arr.push({ cx: 60 + c * 50, cy: 40 + r * 44, delay: (idx++) * 0.08 });
      }
    }
    return arr;
  }, []);
  const total = cells.length * 0.08 + 0.6;
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} preserveAspectRatio="none">
      <style>{`
        @keyframes capsweep-${id} {
          0%, 30% { opacity: 0; transform: scale(0.6) }
          50% { opacity: 1; transform: scale(1.1) }
          100% { opacity: ${infinite ? 0 : 0.55}; transform: scale(1) }
        }
      `}</style>
      {cells.map((c, i) => (
        <polygon key={i} points={pointyHex(c.cx, c.cy, 22)} fill={`${color}66`} stroke={color} strokeWidth="1.5"
          style={{ transformOrigin: `${c.cx}px ${c.cy}px`, animation: `capsweep-${id} ${durationSec}s ease-out ${c.delay}s ${infinite ? 'infinite' : 'forwards'}` }} />
      ))}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────
// Streak Fire — animated emoji with size pulse
// ─────────────────────────────────────────────────────────────
function StreakFire({ size = 24, days = 6, style }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, ...style }}>
      <style>{`@keyframes pace-fire { 0%,100% { transform: scale(1) translateY(0) } 50% { transform: scale(1.15) translateY(-1px) } }`}</style>
      <span style={{ fontSize: size, display: 'inline-block', animation: 'pace-fire 0.9s ease-in-out infinite', filter: 'drop-shadow(0 0 6px rgba(255,107,26,0.6))' }}>🔥</span>
      {days != null && <Jersey size={size * 0.7} color={PACE.orange}>{days}</Jersey>}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────
// Heartbeat dot — pulse for "live" indicator
// ─────────────────────────────────────────────────────────────
function HeartbeatDot({ color = PACE.orange, size = 8, style }) {
  const id = React.useId().replace(/:/g, 'x');
  return (
    <span style={{ display: 'inline-flex', position: 'relative', width: size, height: size, ...style }}>
      <style>{`
        @keyframes hbd-${id} { 0% { transform: scale(0.8); opacity: 1 } 60% { transform: scale(2); opacity: 0 } 100% { transform: scale(2); opacity: 0 } }
        @keyframes hbdc-${id} { 0%,100% { transform: scale(1) } 50% { transform: scale(1.25) } }
      `}</style>
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: color, animation: `hbd-${id} 1.4s ease-out infinite` }} />
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: color, animation: `hbdc-${id} 1.4s ease-in-out infinite` }} />
    </span>
  );
}

// ─────────────────────────────────────────────────────────────
// FloatingEmoji — pops up and floats away (for tap reactions)
// ─────────────────────────────────────────────────────────────
function FloatingEmoji({ emoji, x = 50, y = 50, size = 22, delay = 0, drift = 0 }) {
  const id = React.useId().replace(/:/g, 'x');
  return (
    <div style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, fontSize: size, pointerEvents: 'none' }}>
      <style>{`@keyframes fe-${id} { 0% { transform: translateY(0) scale(0.5); opacity: 0 } 20% { transform: translateY(-12px) scale(1.1); opacity: 1 } 100% { transform: translate(${drift}px, -80px) scale(0.8); opacity: 0 } }`}</style>
      <div style={{ animation: `fe-${id} 1.6s ease-out ${delay}ms infinite` }}>{emoji}</div>
    </div>
  );
}

Object.assign(window, {
  useCounter, CounterText,
  RunningMascot, MascotCrossing,
  Confetti, Sparkles, PulseRing, SpeedLines,
  CaptureSweepOverlay, StreakFire, HeartbeatDot, FloatingEmoji,
});
