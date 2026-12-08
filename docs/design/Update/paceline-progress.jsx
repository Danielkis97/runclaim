// paceline-progress.jsx — Achievements · Trophy Room · Lifetime Stats · Year-in-Review

// ─────────────────────────────────────────────────────────────
// Achievements (28 badges, 8 categories, progress bars)
// ─────────────────────────────────────────────────────────────
function PaceAchievements() {
  const cats = [
    { k: 'all',      l: 'All',       n: 28 },
    { k: 'distance', l: 'Distance',  n: 4, active: true },
    { k: 'streak',   l: 'Streak',    n: 3 },
    { k: 'capture',  l: 'Capture',   n: 5 },
    { k: 'touch',    l: 'Touch',     n: 3 },
    { k: 'team',     l: 'Team',      n: 4 },
    { k: 'region',   l: 'Region',    n: 3 },
    { k: 'group',    l: 'Group',     n: 3 },
  ];
  const badges = [
    { name: '5K finisher',  sub: 'First 5km run',           prog: 100, glyph: '5', color: PACE.teal, earned: true },
    { name: '10K finisher', sub: 'First 10km run',          prog: 100, glyph: 'X', color: PACE.teal, earned: true },
    { name: 'Half marathon',sub: 'Cover 21.1km in one run', prog: 100, glyph: 'H', color: PACE.orange, earned: true },
    { name: 'Marathon',     sub: 'Cover 42.2km in one run', prog: 62, of: '26.1 / 42.2 km', glyph: 'M', color: PACE.violet },
    { name: '100km club',   sub: 'Lifetime distance',       prog: 100, glyph: '100', color: PACE.orange, earned: true },
    { name: '500km club',   sub: 'Lifetime distance',       prog: 84, of: '418 / 500 km', glyph: '500', color: PACE.yellow, near: true },
    { name: '1000km club',  sub: 'Lifetime distance',      prog: 42, of: '418 / 1000', glyph: '1K', color: PACE.violet },
  ];

  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '20px 22px 8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em' }}>Achievements</div>
            <PChip kind="orange" size="sm">12 / 28</PChip>
          </div>
          <div style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>Distance · streak · capture · touch · team · region · group · general</div>
        </div>

        {/* Category chip rail */}
        <div style={{ padding: '8px 16px 12px', display: 'flex', gap: 6, overflow: 'auto' }}>
          {cats.map(c => (
            <div key={c.k} style={{
              flexShrink: 0, padding: '8px 12px', borderRadius: 8,
              background: c.active ? PACE.orange : PACE.surface,
              border: `1px solid ${c.active ? 'transparent' : PACE.border}`,
              color: c.active ? '#0B0D12' : PACE.text,
              fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
              display: 'flex', alignItems: 'center', gap: 6,
            }}>
              <span>{c.l}</span>
              <span style={{ opacity: 0.6, fontWeight: 800 }}>{c.n}</span>
            </div>
          ))}
        </div>

        {/* Badge list */}
        <div style={{ flex: 1, overflow: 'auto', padding: '0 16px 8px' }}>
          {badges.map(b => <BadgeRow key={b.name} b={b} />)}
        </div>

        <PaceTabBar active="me" />
      </div>
    </AndroidDevice>
  );
}

function BadgeRow({ b }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      padding: '12px 12px', borderRadius: 12, marginBottom: 8,
      background: b.earned ? 'rgba(255,107,26,0.06)' : PACE.surface,
      border: `1px solid ${b.near ? 'rgba(255,217,61,0.4)' : (b.earned ? 'rgba(255,107,26,0.3)' : PACE.border)}`,
    }}>
      {/* hex badge */}
      <div style={{ width: 48, height: 48, position: 'relative', flexShrink: 0 }}>
        <svg width="48" height="48" viewBox="0 0 48 48">
          <polygon points={pointyHex(24, 24, 22)} fill={b.earned ? b.color : 'rgba(255,255,255,0.03)'}
            stroke={b.earned ? b.color : PACE.border} strokeWidth="1.5" />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900,
          fontSize: b.glyph.length > 2 ? 12 : 18, letterSpacing: '-0.04em',
          color: b.earned ? '#0B0D12' : PACE.textDim }}>{b.glyph}</div>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>{b.name}</span>
          {b.near && <PChip kind="yellow" size="sm">Nearly there</PChip>}
        </div>
        <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 2 }}>{b.sub}</div>
        {/* progress bar */}
        <div style={{ marginTop: 7, height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 2 }}>
          <div style={{ height: '100%', width: `${b.prog}%`, background: b.earned ? PACE.orange : (b.near ? PACE.yellow : PACE.violet), borderRadius: 2 }} />
        </div>
        {b.of && (
          <div style={{ marginTop: 4, fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{b.of}</div>
        )}
      </div>

      {b.earned && <span style={{ color: PACE.orange, fontSize: 18 }}>✓</span>}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Trophy Room / Hall of Fame
// ─────────────────────────────────────────────────────────────
function PaceTrophyRoom() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
        {/* Hero */}
        <div style={{ position: 'relative', padding: '20px 22px 24px', overflow: 'hidden', borderBottom: `1px solid ${PACE.border}` }}>
          <div style={{ position: 'absolute', right: -80, top: -80, width: 280, height: 280, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,217,61,0.20), transparent 70%)' }} />
          <div style={{ position: 'relative' }}>
            <PChip kind="yellow" size="sm">🏆 Hall of fame</PChip>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 38, letterSpacing: '-0.035em', marginTop: 8, lineHeight: 1 }}>
              Trophy<br/>room.
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <TrophyTile v="12" l="Badges" c={PACE.orange} />
              <TrophyTile v="4"  l="Milestones" c={PACE.yellow} />
              <TrophyTile v="3"  l="Wins" c={PACE.teal} />
            </div>
          </div>
        </div>

        {/* Lifetime milestones */}
        <ProgSection title="Lifetime milestones">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              { name: '5K · 10K · half',  sub: 'All three',     icon: '🎽', c: PACE.teal,   done: true },
              { name: '100km club',       sub: 'Lifetime',      icon: '💯', c: PACE.orange, done: true },
              { name: 'First marathon',   sub: '26.1 / 42.2 km',icon: '🥇', c: PACE.violet, prog: 62 },
              { name: '500km club',       sub: '418 / 500 km',  icon: '🎖', c: PACE.yellow, prog: 84, near: true },
            ].map(m => <MilestoneCard key={m.name} m={m} />)}
          </div>
        </ProgSection>

        {/* Team-challenge wins */}
        <ProgSection title="Team challenge wins · 3">
          {[
            { title: 'March madness',      sub: 'Team orange · 1820 km · #1', date: 'Mar 2026', c: PACE.orange },
            { title: 'Winter base mileage',sub: 'Team orange · 940 km · #1',  date: 'Feb 2026', c: PACE.orange },
            { title: 'New year sprint',    sub: 'Team orange · 320 km · #1',  date: 'Jan 2026', c: PACE.orange },
          ].map((w, i) => (
            <div key={w.title} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '11px 14px', background: PACE.surface, borderRadius: 10,
              border: `1px solid ${PACE.border}`, marginBottom: 6,
            }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: `${w.c}26`, border: `1px solid ${w.c}66`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>🏆</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 14 }}>{w.title}</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>{w.sub}</div>
              </div>
              <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{w.date}</div>
            </div>
          ))}
        </ProgSection>

        <div style={{ height: 16 }} />
      </div>
    </AndroidDevice>
  );
}
function TrophyTile({ v, l, c }) {
  return (
    <div style={{ flex: 1, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: `1px solid ${PACE.border}` }}>
      <Jersey size={22} color={c}>{v}</Jersey>
      <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 2 }}>{l}</div>
    </div>
  );
}
function MilestoneCard({ m }) {
  return (
    <div style={{
      padding: '12px 12px', borderRadius: 12,
      background: m.done ? 'rgba(255,107,26,0.06)' : PACE.surface,
      border: `1px solid ${m.near ? 'rgba(255,217,61,0.4)' : (m.done ? 'rgba(255,107,26,0.3)' : PACE.border)}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ width: 34, height: 34, borderRadius: 8, background: `${m.c}33`, border: `1px solid ${m.c}66`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{m.icon}</div>
        {m.done && <span style={{ color: m.c, fontSize: 14 }}>✓</span>}
        {m.near && <PChip kind="yellow" size="sm">Close</PChip>}
      </div>
      <div style={{ fontFamily: PACE.display, fontWeight: 700, fontSize: 13, marginTop: 8 }}>{m.name}</div>
      <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.04em', textTransform: 'uppercase', marginTop: 1 }}>{m.sub}</div>
      {m.prog != null && (
        <div style={{ marginTop: 8, height: 3, background: 'rgba(255,255,255,0.06)', borderRadius: 2 }}>
          <div style={{ height: '100%', width: `${m.prog}%`, background: m.near ? PACE.yellow : m.c, borderRadius: 2 }} />
        </div>
      )}
    </div>
  );
}
function ProgSection({ title, children }) {
  return (
    <div style={{ padding: '18px 22px 0' }}>
      <div style={{ fontFamily: PACE.mono, fontSize: 10.5, color: PACE.textDim, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 10 }}>{title}</div>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Lifetime stats dashboard
// ─────────────────────────────────────────────────────────────
function PaceLifetime() {
  const years = [
    { y: '2026', km: 418, peak: false },
    { y: '2025', km: 1180, peak: true },
    { y: '2024', km: 940 },
    { y: '2023', km: 620 },
    { y: '2022', km: 280 },
  ];
  const max = Math.max(...years.map(y => y.km));
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
        <div style={{ padding: '20px 22px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 28, letterSpacing: '-0.03em' }}>Lifetime</div>
          <PChip kind="ghost" size="sm">Since 2022</PChip>
        </div>

        {/* Hero counts */}
        <div style={{ padding: '4px 22px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <BigStat v="3,438" l="Total km"          c={PACE.orange} />
          <BigStat v="312"   l="Activities"        c={PACE.text} />
          <BigStat v="284h"  l="On feet"           c={PACE.text} />
          <BigStat v="2,840" l="Cells captured"   c={PACE.orange} />
        </div>

        {/* Year bar chart */}
        <ProgSection title="By year">
          <div style={{ background: PACE.surface, borderRadius: 12, padding: '14px 16px', border: `1px solid ${PACE.border}` }}>
            {years.map(yr => (
              <div key={yr.y} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <div style={{ width: 38, fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.04em' }}>{yr.y}</div>
                <div style={{ flex: 1, height: 18, background: 'rgba(255,255,255,0.04)', borderRadius: 4, position: 'relative', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${(yr.km / max) * 100}%`,
                    background: yr.peak ? PACE.yellow : (yr.y === '2026' ? PACE.orange : 'rgba(255,107,26,0.45)'), borderRadius: 4 }} />
                  {yr.peak && (
                    <div style={{ position: 'absolute', right: 6, top: 0, bottom: 0, display: 'flex', alignItems: 'center', fontFamily: PACE.mono, fontSize: 9, color: '#0B0D12', fontWeight: 700, letterSpacing: '0.06em' }}>PEAK</div>
                  )}
                </div>
                <div style={{ width: 56, textAlign: 'right' }}>
                  <Jersey size={14} color={PACE.text}>{yr.km}</Jersey>
                  <div style={{ fontFamily: PACE.mono, fontSize: 8.5, color: PACE.textFaint, letterSpacing: '0.06em' }}>km</div>
                </div>
              </div>
            ))}
          </div>
        </ProgSection>

        {/* Records */}
        <ProgSection title="Personal records">
          {[
            { l: 'Longest run',       v: '32.1 km', sub: 'Cedar Park · Oct 2025', c: PACE.orange },
            { l: 'Fastest pace',      v: '4:18 /km', sub: 'Riverside · May 2025', c: PACE.teal },
            { l: 'Best capture week', v: '+128 cells', sub: 'Wk 24 · 2025',       c: PACE.yellow },
            { l: 'Most-active year',  v: '2025', sub: '1,180 km · 134 runs',     c: PACE.violet },
          ].map((r, i) => (
            <div key={r.l} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
              padding: '13px 14px', background: PACE.surface, borderRadius: 10, marginBottom: 6,
              border: `1px solid ${PACE.border}`,
            }}>
              <div>
                <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textDim, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{r.l}</div>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textFaint, letterSpacing: '0.04em', marginTop: 1, textTransform: 'uppercase' }}>{r.sub}</div>
              </div>
              <Jersey size={22} color={r.c}>{r.v}</Jersey>
            </div>
          ))}
        </ProgSection>

        <div style={{ height: 16 }} />
      </div>
    </AndroidDevice>
  );
}
function BigStat({ v, l, c }) {
  return (
    <div style={{ padding: '14px 16px', borderRadius: 12, background: PACE.surface, border: `1px solid ${PACE.border}` }}>
      <Jersey size={30} color={c}>{v}</Jersey>
      <div style={{ fontFamily: PACE.mono, fontSize: 10, color: PACE.textFaint, letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: 4 }}>{l}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Year-in-Review recap (shareable card style)
// ─────────────────────────────────────────────────────────────
function PaceYearInReview() {
  return (
    <AndroidDevice dark width={360} height={780}>
      <div style={{ background: PACE.bg, color: PACE.text, height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
        {/* Backdrop with hexes + glow */}
        <div style={{ position: 'absolute', inset: 0, opacity: 0.18 }}>
          <HexMap width={360} height={780} r={26} pointy palette={PACE_OWNERS}
            ownership={makeOwnership({ centerCol: 5, centerRow: 9, claimRadius: 3 })}
            bg={PACE.bg} showStreets={false} />
        </div>
        <div style={{ position: 'absolute', right: -150, top: -150, width: 380, height: 380, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,107,26,0.30), transparent 65%)' }} />
        <div style={{ position: 'absolute', left: -120, bottom: 80, width: 320, height: 320, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,217,61,0.18), transparent 65%)' }} />

        <div style={{ position: 'relative', padding: '24px 22px 20px', display: 'flex', flexDirection: 'column', height: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <PaceMark size={28} fg={PACE.orange} bg={PACE.bg} />
            <PChip kind="ghost" size="sm">2025 recap</PChip>
          </div>

          {/* Big year */}
          <div style={{ marginTop: 18 }}>
            <PChip kind="orange" size="sm">Your year</PChip>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 120, letterSpacing: '-0.055em', lineHeight: 0.85, marginTop: 6, color: PACE.text }}>
              <span style={{ color: PACE.orange }}>2025</span>
            </div>
            <div style={{ fontFamily: PACE.display, fontStyle: 'italic', fontWeight: 900, fontSize: 32, letterSpacing: '-0.035em', lineHeight: 1, marginTop: 4 }}>
              You ran <span style={{ color: PACE.orange }}>1,180 km</span>
            </div>
            <div style={{ fontFamily: PACE.mono, fontSize: 11, color: PACE.textDim, letterSpacing: '0.06em', textTransform: 'uppercase', marginTop: 4 }}>
              134 runs · 96 hours · 2,148 blocks
            </div>
          </div>

          {/* Headlines */}
          <div style={{ marginTop: 24, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {[
              { l: 'Best month',    v: 'October', sub: '184 km', c: PACE.yellow },
              { l: 'Longest run',   v: '32.1 km', sub: 'Oct 12',  c: PACE.orange },
              { l: 'Streak peak',   v: '🔥 41',   sub: 'Days',    c: PACE.teal },
              { l: 'Team finish',   v: '#1',      sub: 'Orange',  c: PACE.orange },
            ].map(h => (
              <div key={h.l} style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(11,13,18,0.65)', backdropFilter: 'blur(20px)', border: `1px solid ${PACE.borderHi}` }}>
                <div style={{ fontFamily: PACE.mono, fontSize: 9, color: PACE.textFaint, letterSpacing: '0.1em', textTransform: 'uppercase' }}>{h.l}</div>
                <Jersey size={22} color={h.c}>{h.v}</Jersey>
                <div style={{ fontFamily: PACE.mono, fontSize: 9.5, color: PACE.textDim, letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: 2 }}>{h.sub}</div>
              </div>
            ))}
          </div>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 8 }}>
            <button style={{ flex: 1, padding: '14px 0', borderRadius: 12, border: 'none', background: PACE.orange, color: '#0B0D12', fontFamily: PACE.display, fontWeight: 900, fontStyle: 'italic', fontSize: 14, letterSpacing: '0.02em', textTransform: 'uppercase', boxShadow: `0 6px 16px rgba(255,107,26,0.30)` }}>Share recap →</button>
            <button style={{ padding: '14px 16px', borderRadius: 12, border: `1px solid ${PACE.borderHi}`, background: 'rgba(11,13,18,0.65)', backdropFilter: 'blur(20px)', color: PACE.text, fontFamily: PACE.mono, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Save</button>
          </div>
        </div>
      </div>
    </AndroidDevice>
  );
}

Object.assign(window, { PaceAchievements, BadgeRow, PaceTrophyRoom, PaceLifetime, PaceYearInReview, TrophyTile, MilestoneCard, BigStat, ProgSection });
