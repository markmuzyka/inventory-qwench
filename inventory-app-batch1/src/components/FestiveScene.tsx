// Decorations for the sign-in page: falling snow, a string of lights across
// the top, and a decorated tree with a star. Pure pictures, no scripts.
// (No random numbers, so the page looks the same on the server and in the browser.)

const COLORS = ['#ff4d5e', '#ffd54a', '#4ade80', '#38bdf8', '#f472b6', '#fb923c'];

// Points along a gently sagging wire: from (x0,y0) to (x1,y1), dipping by `sag`.
function wire(x0: number, y0: number, x1: number, y1: number, sag: number, count: number) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2 + sag * 2;
  const d = `M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}`;
  const bulbs = Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    return { x, y: y + 5 };
  });
  return { d, bulbs };
}

// Twinkling stars in the night sky (small dots and a few sparkles).
export function Stars() {
  const stars = Array.from({ length: 26 }, (_, i) => ({
    left: `${(i * 37 + 11) % 100}%`,
    top: `${(i * 23 + (i % 5) * 7) % 78}%`,
    size: 2 + ((i * 5) % 4), // 2..5 px
    sparkle: i % 7 === 0,
    delay: `${-((i * 7) % 30) / 10}s`,
    duration: `${2 + ((i * 3) % 4)}s`,
  }));
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {stars.map((st, i) =>
        st.sparkle ? (
          <svg
            key={i}
            viewBox="0 0 20 20"
            className="xm-sparkle absolute"
            style={{ left: st.left, top: st.top, width: 12 + st.size * 2, height: 12 + st.size * 2, animationDelay: st.delay, animationDuration: st.duration }}
          >
            <path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" fill="#fff6c2" />
          </svg>
        ) : (
          <span
            key={i}
            className="xm-sparkle absolute rounded-full bg-white"
            style={{ left: st.left, top: st.top, width: st.size, height: st.size, animationDelay: st.delay, animationDuration: st.duration }}
          />
        ),
      )}
    </div>
  );
}

export function Snow() {
  const flakes = Array.from({ length: 16 }, (_, i) => {
    const size = 3 + ((i * 7) % 5); // 3..7 px
    return {
      left: `${(i * 29) % 100}%`,
      size,
      duration: 9 + ((i * 5) % 11),
      delay: -((i * 3) % 17),
      drift: ((i % 2 === 0 ? 1 : -1) * (10 + ((i * 11) % 40))) + 'px',
      opacity: 0.45 + ((i * 13) % 50) / 100,
    };
  });
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="xm-flake"
          style={{
            left: f.left,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            ['--xm-drift' as string]: f.drift,
          }}
        />
      ))}
    </div>
  );
}

export function LightsGarland() {
  const swags = [wire(-10, 4, 140, 6, 14, 8), wire(140, 6, 290, 6, 16, 8), wire(290, 6, 410, 4, 12, 7)];
  let n = 0;
  return (
    <svg viewBox="0 0 400 46" className="pointer-events-none absolute left-0 top-0 w-full" preserveAspectRatio="none" aria-hidden="true">
      {swags.map((s, i) => (
        <g key={i}>
          <path d={s.d} fill="none" stroke="#0b1d33" strokeWidth="2.2" />
          {s.bulbs.map((b, j) => {
            const k = n++;
            const color = COLORS[k % COLORS.length];
            return (
              <g key={j}>
                <rect x={b.x - 1.6} y={b.y - 8} width="3.2" height="5" rx="1" fill="#0b1d33" />
                <ellipse
                  className="xm-bulb"
                  cx={b.x}
                  cy={b.y}
                  rx="4.2"
                  ry="5.6"
                  fill={color}
                  style={{ color, animationDelay: `${(k % 5) * 0.35}s` }}
                />
                <ellipse cx={b.x - 1.2} cy={b.y - 1.6} rx="1.1" ry="1.8" fill="#fff" opacity="0.55" />
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

export function ChristmasTree({ className = '' }: { className?: string }) {
  // [cx, cy, r, color]
  const baubles: [number, number, number, string][] = [
    [88, 98, 6, '#ff4d5e'], [118, 112, 5.5, '#ffd54a'], [70, 128, 6, '#38bdf8'],
    [104, 140, 6.5, '#f472b6'], [134, 150, 6, '#ff4d5e'], [58, 168, 6.5, '#ffd54a'],
    [92, 176, 6, '#4ade80'], [126, 182, 6.5, '#38bdf8'], [152, 192, 6, '#f472b6'],
    [44, 198, 6, '#ff4d5e'], [80, 204, 6.5, '#ffd54a'], [114, 208, 6, '#fb923c'],
  ];
  const lights: [number, number][] = [[96, 82], [112, 124], [80, 150], [118, 160], [66, 186], [102, 192], [140, 204], [58, 212]];
  return (
    <svg viewBox="0 0 200 250" className={className} role="img" aria-label="Decorated New Year tree">
      <defs>
        <linearGradient id="xm-green" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f9e5b" />
          <stop offset="1" stopColor="#14633a" />
        </linearGradient>
        <radialGradient id="xm-gold" cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#fff6c2" />
          <stop offset="1" stopColor="#f5b301" />
        </radialGradient>
      </defs>

      {/* trunk */}
      <rect x="88" y="218" width="24" height="24" rx="3" fill="#7a4a24" />
      {/* tiers */}
      <path d="M100 52 L148 122 Q100 134 52 122 Z" fill="url(#xm-green)" />
      <path d="M100 92 L162 172 Q100 188 38 172 Z" fill="url(#xm-green)" />
      <path d="M100 138 L176 222 Q100 240 24 222 Z" fill="url(#xm-green)" />
      {/* snow on the branches */}
      <path d="M52 122 Q100 134 148 122 Q130 128 100 127 Q70 128 52 122 Z" fill="#fff" opacity="0.85" />
      <path d="M38 172 Q100 188 162 172 Q132 180 100 179 Q68 180 38 172 Z" fill="#fff" opacity="0.85" />
      <path d="M24 222 Q100 240 176 222 Q140 232 100 231 Q60 232 24 222 Z" fill="#fff" opacity="0.9" />
      {/* garland */}
      <path d="M62 112 Q100 128 140 108" fill="none" stroke="#ffd54a" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
      <path d="M48 160 Q100 184 154 156" fill="none" stroke="#ff4d5e" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
      <path d="M34 208 Q100 236 168 206" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" />
      {/* tiny lights */}
      {lights.map(([x, y], i) => (
        <circle key={i} className="xm-bulb" cx={x} cy={y} r="2.8" fill="#fff3a0" style={{ color: '#fff3a0', animationDelay: `${(i % 4) * 0.4}s` }} />
      ))}
      {/* baubles */}
      {baubles.map(([x, y, r, c], i) => (
        <g key={i}>
          <rect x={x - 1.3} y={y - r - 3} width="2.6" height="3.4" fill="#d9d9d9" />
          <circle cx={x} cy={y} r={r} fill={c} />
          <circle cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.28} fill="#fff" opacity="0.6" />
        </g>
      ))}
      {/* star */}
      <g className="xm-star">
        <polygon
          points="100,16 106.2,34 125,34.4 110,45.6 115.4,63.6 100,53 84.6,63.6 90,45.6 75,34.4 93.8,34"
          fill="url(#xm-gold)"
          stroke="#e09f00"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
