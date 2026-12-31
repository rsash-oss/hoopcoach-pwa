// NBA & WNBA star archetypes with custom jersey-number badges and team-inspired colours.

export const STARS = [
  { id: 'curry', name: 'Stephen Curry', num: '30', style: 'Splash & Quick Handle', bg: '#1d4ed8', trim: '#facc15' },
  { id: 'kyrie', name: 'Kyrie Irving', num: '11', style: 'Handle Wizard', bg: '#1e3a8a', trim: '#e2e8f0' },
  { id: 'ja', name: 'Ja Morant', num: '12', style: 'Speed & Bounce', bg: '#0f172a', trim: '#38bdf8' },
  { id: 'luka', name: 'Luka Dončić', num: '77', style: 'Pace & Control', bg: '#0369a1', trim: '#f8fafc' },
  { id: 'sga', name: 'Shai G-A', num: '2', style: 'Shifty Hesitation', bg: '#0284c7', trim: '#f97316' },
  { id: 'wemby', name: 'Victor Wembanyama', num: '1', style: 'Long & Smooth', bg: '#18181b', trim: '#cbd5e1' },
  { id: 'tatum', name: 'Jayson Tatum', num: '0', style: 'All-Around Scorer', bg: '#15803d', trim: '#f8fafc' },
  { id: 'ant', name: 'Anthony Edwards', num: '5', style: 'Explosive First Step', bg: '#1e293b', trim: '#4ade80' },
  { id: 'clark', name: 'Caitlin Clark', num: '22', style: 'Deep & Handles', bg: '#1e3a8a', trim: '#facc15' },
];

export const getStar = (id) => STARS.find((s) => s.id === id) || STARS[0];

export function jerseySvg(starId, size = 40) {
  const s = getStar(starId);
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M12 6 L18 6 Q24 12 30 6 L36 6 L40 16 L36 18 L36 42 L12 42 L12 18 L8 16 Z"
          fill="${s.bg}" stroke="${s.trim}" stroke-width="2.5" stroke-linejoin="round"/>
    <text x="24" y="30" text-anchor="middle" fill="${s.trim}" font-family="system-ui,sans-serif"
          font-weight="900" font-size="${s.num.length > 1 ? 13 : 15}">${s.num}</text>
  </svg>`;
}
