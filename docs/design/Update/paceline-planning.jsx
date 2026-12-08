// paceline-planning.jsx — Weekly Planner · Calendar Grid · Per-km Splits · Saved Routes

// ─────────────────────────────────────────────────────────────
// Weekly workout planner
// ─────────────────────────────────────────────────────────────
function PacePlanner() {
  const week = [
    { d: 'Mon', t: 'Easy',      km: '5k',  pace: '6:30',  c: PACE.teal,    done: true },
    { d: 'Tue', t: 'Tempo',     km: '8k',  pace: '5:00',  c: PACE.orange,  done: true },
    { d: 'Wed', t: 'Rest',      km: '—',   pace: '—',     c: PACE.textDim, rest: true },
    { d: 'Thu', t: 'Intervals', km: '6×400', pace: '4:20', c: PACE.pink,    done: true },
    { d: 'Fri', t: 'Easy',      km: '5k',  pace: '6:30',  c: PACE.teal,    today: true },
    { d: 'Sat', t: 'Long',      km: '18k', pace: '6:00',  c: PACE.violet },
    { d: 'Sun', t: 'Race',      km: '10k', pace: '4:45',  c: PACE.yellow },
  ];
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 22px 6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Plan · week 22</div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em', marginTop: 2 }}>This week</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <PIcoBtn>‹</PIcoBtn>
            <PIcoBtn>›</PIcoBtn>
          </div>
        </div>

        {/* Progress strip */}
        <div style={{ padding: '4px 22px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 6 }}>
            <span>3 / 6 done</span>
            <span>42 / 57 km</span>
          </div>
          <div style={{ height: 6, background: PACE.surface, borderRadius: 3, position: 'relative' }}>
            <div style={{ height: '100%', width: '50%', background: PACE.orange, borderRadius: 3 }} />
          </div>
        </div>

        {/* Day rows */}
        <div style={{ flex: 1, overflow: 'auto', padding: '0 16px' }}>
          {week.map((d, i) => (
            <div key={d.d} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '12px 14px', borderRadius: 12, marginBottom: 6,
              background: d.today ? 'rgba(255,107,26,0.12)' : PACE.surface,
              border: `1px solid ${d.today ? 'rgba(255,107,26,0.5)' : PACE.border}`,
            }}>
              <div style={{ width: 42, textAlign: 'center' }}>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: d.today ? PACE.orange : PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase', fontWeight: 700 }}>{d.d}</div>
                <Jersey size={20} color={d.today ? PACE.orange : (d.done ? PACE.text : PACE.textDim)}>{String(i + 9).padStart(2,'0')}</Jersey>
              </div>
              <div style={{ width: 8, alignSelf: 'stretch', borderRadius: 2, background: d.c }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14.5 }}>{d.t}</span>
                  {d.today && <PChip kind="orange" size="sm">Today</PChip>}
                </div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 2 }}>
                  {d.km} {!d.rest && '· ' + d.pace + ' /km'}
                </div>
              </div>
              {d.done && <span style={{ color: PACE.teal, fontSize: 18 }}>✓</span>}
              {!d.done && !d.rest && !d.today && <span style={{ color: PACE.textFaint, fontSize: 14 }}>○</span>}
              {d.rest && <PChip kind="ghost" size="sm">Rest</PChip>}
            </div>
          ))}
        </div>

        {/* CTA */}
        <div style={{ padding: '6px 16px 8px' }}>
          <button style={{
            width: '100%', padding: '14px 0', border: 'none', borderRadius: 12,
            background: PACE.orange, color: '#0B0D12',
            fontFamily: PACE.display, fontWeight: 900, fontSize: 14, fontStyle: 'italic',
            letterSpacing: '0.02em', textTransform: 'uppercase',
            boxShadow: `0 6px 16px rgba(255,107,26,0.30)`,
          }}>Run today's session →</button>
        </div>

        <PaceTabBar active="board" />
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Calendar history grid
// ─────────────────────────────────────────────────────────────
function PaceCalendar() {
  // 6 weeks x 7 days = 42 cells (May 2026)
  const days = [];
  for (let i = 0; i < 42; i++) {
    const day = i - 4; // offset so 1 lands Friday-ish
    let state = 'empty';
    if (day < 1 || day > 31) state = 'outside';
    else {
      // sample distribution
      const r = (day * 31 + 7) % 100;
      if (r < 18) state = 'big';
      else if (r < 38) state = 'normal';
      else if (r < 50) state = 'small';
      else if (day < 21) state = 'rest';
      else state = 'empty';
      if (day === 18) state = 'today';
    }
    days.push({ day, state });
  }

  const stateStyles = {
    today:  { bg: PACE.orange, fg: '#0B0D12', bd: 'transparent' },
    big:    { bg: 'rgba(255,107,26,0.55)', fg: '#0B0D12', bd: 'transparent' },
    normal: { bg: 'rgba(255,107,26,0.32)', fg: PACE.text, bd: 'transparent' },
    small:  { bg: 'rgba(255,107,26,0.14)', fg: PACE.text, bd: 'transparent' },
    rest:   { bg: PACE.surface, fg: PACE.textDim, bd: PACE.border },
    empty:  { bg: 'transparent', fg: PACE.textFaint, bd: PACE.border },
    outside:{ bg: 'transparent', fg: 'transparent', bd: 'transparent' },
  };

  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 22px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>History</div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em', marginTop: 2 }}>May 2026</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <PIcoBtn>‹</PIcoBtn>
            <PIcoBtn>›</PIcoBtn>
          </div>
        </div>

        {/* Month stats */}
        <div style={{ padding: '6px 22px 12px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <CalStat v="184" l="km" c={PACE.orange} />
          <CalStat v="18"  l="runs" c={PACE.text} />
          <CalStat v="🔥21" l="streak" c={PACE.teal} />
        </div>

        {/* Day-of-week labels */}
        <div style={{ padding: '0 22px', display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 6 }}>
          {['M','T','W','T','F','S','S'].map((d, i) => (
            <div key={i} style={{ textAlign: 'center', fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.06em', fontWeight: 700 }}>{d}</div>
          ))}
        </div>

        {/* Grid */}
        <div style={{ padding: '0 22px', display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
          {days.map((d, i) => {
            const st = stateStyles[d.state];
            return (
              <div key={i} style={{
                aspectRatio: '1 / 1', borderRadius: 6,
                background: st.bg, color: st.fg,
                border: `1px solid ${st.bd}`,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                fontFamily: PACE.mono, fontSize: 11, fontWeight: 700,
                position: 'relative',
              }}>
                {d.state !== 'outside' && d.day > 0 && d.day <= 31 && <span>{d.day}</span>}
                {d.state === 'big' && <span style={{ fontSize: 8, opacity: 0.7, marginTop: -2 }}>LONG</span>}
                {d.state === 'today' && <span style={{ position: 'absolute', top: 2, right: 4, fontSize: 8, fontWeight: 800 }}>•</span>}
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div style={{ padding: '14px 22px 0', display: 'flex', gap: 14, alignItems: 'center', fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          <span>Less</span>
          {['rest','small','normal','big'].map(s => {
            const st = stateStyles[s];
            return <div key={s} style={{ width: 18, height: 18, borderRadius: 4, background: st.bg, border: `1px solid ${st.bd}` }} />;
          })}
          <span>More</span>
        </div>

        <div style={{ flex: 1 }} />
        <PaceTabBar active="board" />
      </div>
    </AndroidDevice>
  );
}
function CalStat({ v, l, c }) {
  return (
    <div style={{ padding: '10px 12px', borderRadius: 10, background: PACE.surface, border: `1px solid ${PACE.border}` }}>
      <Jersey size={20} color={c}>{v}</Jersey>
      <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Per-km Pace-Zone Splits (post-run detail)
// ─────────────────────────────────────────────────────────────
function PaceSplits() {
  const zoneColors = {
    1: PACE.teal,
    2: '#9DD66B',
    3: PACE.yellow,
    4: PACE.orange,
    5: PACE.pink,
  };
  const splits = [
    { km: 1, time: '6:14', zone: 2 },
    { km: 2, time: '5:48', zone: 3 },
    { km: 3, time: '5:32', zone: 3 },
    { km: 4, time: '5:01', zone: 4 },
    { km: 5, time: '4:38', zone: 5, fastest: true },
    { km: 6, time: '5:12', zone: 4 },
    { km: 7, time: '5:42', zone: 3 },
    { km: 8, time: '6:04', zone: 2 },
  ];
  const maxSec = 6 * 60 + 14;
  const minSec = 4 * 60 + 38;
  const range = maxSec - minSec;
  const secs = s => { const [m, sec] = s.split(':').map(Number); return m * 60 + sec; };

  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 22px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Tempo · 8.0 km · 43:11</div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 26, letterSpacing: '-0.03em', marginTop: 2 }}>Splits</div>
          </div>
          <PChip kind="ghost" size="sm">Detail</PChip>
        </div>

        {/* Zone legend */}
        <div style={{ padding: '8px 22px 12px', display: 'flex', gap: 6 }}>
          {[1,2,3,4,5].map(z => (
            <div key={z} style={{ flex: 1, padding: '6px 0', borderRadius: 6, background: zoneColors[z], color: z >= 4 ? '#0B0D12' : '#0B0D12', textAlign: 'center', fontFamily: PACE.mono, fontSize: 10, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Z{z}
            </div>
          ))}
        </div>

        {/* Splits bars */}
        <div style={{ flex: 1, overflow: 'auto', padding: '0 22px' }}>
          {splits.map(s => {
            const w = 100 - ((secs(s.time) - minSec) / range) * 70;
            return (
              <div key={s.km} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: s.km === 1 ? 'none' : `1px solid ${PACE.border}` }}>
                <div style={{ width: 30 }}>
                  <Jersey size={14} color={s.fastest ? PACE.yellow : PACE.text}>{s.km}</Jersey>
                  <div style={{ fontFamily: PACE.mono, fontSize: 8, color: PACE.textFaint, letterSpacing: '0.06em' }}>KM</div>
                </div>
                <div style={{ flex: 1, height: 22, background: 'rgba(255,255,255,0.04)', borderRadius: 4, position: 'relative', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${w}%`, background: zoneColors[s.zone], borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 8 }}>
                    {s.fastest && <span style={{ fontFamily: PACE.mono, fontSize: 9, color: '#0B0D12', fontWeight: 800, letterSpacing: '0.06em' }}>★ FAST</span>}
                  </div>
                </div>
                <div style={{ width: 54, textAlign: 'right' }}>
                  <Jersey size={14} color={s.fastest ? PACE.yellow : PACE.text}>{s.time}</Jersey>
                  <div style={{ fontFamily: PACE.mono, fontSize: 8, color: PACE.textFaint, letterSpacing: '0.06em' }}>/KM</div>
                </div>
                <PChip kind="ghost" size="sm">Z{s.zone}</PChip>
              </div>
            );
          })}
        </div>

        {/* Summary */}
        <div style={{ padding: '12px 22px 12px', display: 'flex', gap: 8 }}>
          <BigStat v="5:24" l="Avg pace" c={PACE.orange} />
          <BigStat v="4:38" l="Fastest"  c={PACE.yellow} />
          <BigStat v="6:14" l="Slowest"  c={PACE.text} />
        </div>
      </div>
    </AndroidDevice>
  );
}

// ─────────────────────────────────────────────────────────────
// Saved Routes Library
// ─────────────────────────────────────────────────────────────
function PaceSavedRoutes() {
  const routes = [
    { name: 'Cedar Park 5K',        km: '5.2', cells: 38, last: '3 days ago',  pinned: true,  path: 'M 30 50 Q 80 20 150 30 Q 220 40 245 65 Q 220 85 140 80 Q 60 80 30 60 Z' },
    { name: 'Riverside loop',       km: '8.7', cells: 64, last: 'Yesterday',                  path: 'M 20 70 Q 80 30 160 50 Q 240 70 250 25' },
    { name: 'Brooklyn-N grid',      km: '6.1', cells: 42, last: '1 week ago',                 path: 'M 40 30 L 130 30 L 130 70 L 240 70 L 240 30 L 200 30' },
    { name: 'Hill repeats — short', km: '3.4', cells: 22, last: '2 weeks',                    path: 'M 30 70 Q 70 20 110 60 Q 150 20 190 60 Q 230 20 260 50' },
  ];
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 22px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Library · 12 saved</div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em', marginTop: 2 }}>Saved routes</div>
          </div>
          <PChip kind="orange" size="sm">+ New</PChip>
        </div>

        <div style={{ padding: '6px 16px 0', display: 'flex', gap: 6, overflowX: 'auto' }}>
          <PChip kind="orange" size="sm">All</PChip>
          <PChip kind="ghost" size="sm">Pinned</PChip>
          <PChip kind="ghost" size="sm">Loops</PChip>
          <PChip kind="ghost" size="sm">Open</PChip>
          <PChip kind="ghost" size="sm">By distance</PChip>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '12px 16px 8px' }}>
          {routes.map(r => (
            <div key={r.name} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '12px 12px', borderRadius: 12, marginBottom: 8,
              background: PACE.surface, border: `1px solid ${PACE.border}`,
            }}>
              <div style={{ width: 78, height: 60, borderRadius: 8, background: PACE.bg, border: `1px solid ${PACE.border}`, overflow: 'hidden' }}>
                <svg width="78" height="60" viewBox="0 0 280 100" style={{ display: 'block' }}>
                  <rect width="280" height="100" fill={PACE.bg} />
                  <path d={r.path} fill={r.path.endsWith('Z') ? 'rgba(255,107,26,0.15)' : 'none'} stroke={PACE.orange} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>{r.name}</span>
                  {r.pinned && <PChip kind="yellow" size="sm">📌</PChip>}
                </div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 3 }}>
                  {r.km} km · {r.cells} cells · {r.last}
                </div>
              </div>
              <PChip kind="orange" size="sm">▶ Run</PChip>
            </div>
          ))}
        </div>

        <PaceTabBar active="map" />
      </div>
    </AndroidDevice>
  );
}

Object.assign(window, { PacePlanner, PaceCalendar, CalStat, PaceSplits, PaceSavedRoutes });
