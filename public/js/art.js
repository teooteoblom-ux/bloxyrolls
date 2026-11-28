/* =========================================================
   Original BloxyRolls artwork, drawn as inline SVG.
   Swap any of these for image files later if you like.
   ========================================================= */
let uid = 0;
const nid = (p) => `${p}${++uid}`;

/* ---------- pets ---------- */
const PETS = {
  ember_pup:     { body: '#FF9A5C', dark: '#D9532B', belly: '#FFE0C2', ears: 'floppy', earColor: '#B8401E', extra: ['flame'] },
  sunny_bee:     { body: '#FFD84A', dark: '#E09F00', belly: '#FFF3B0', ears: 'none', extra: ['wingsBee', 'stripes', 'antenna'] },
  candy_panda:   { body: '#F8F6FF', dark: '#C9C3E0', belly: '#FFFFFF', ears: 'bear', earColor: '#2C2840', extra: ['patches'] },
  cosmic_bunny:  { body: '#C6A8FF', dark: '#8457E6', belly: '#EFE4FF', ears: 'bunny', inner: '#FFB3D9', extra: ['stars'] },
  frost_owl:     { body: '#A2D0FF', dark: '#4E8EE0', belly: '#E6F3FF', ears: 'tufts', extra: ['wingsOwl', 'beak'] },
  crystal_fox:   { body: '#5EEAD4', dark: '#0F9C8C', belly: '#DAFFF8', ears: 'fox', inner: '#E6FFFB', extra: ['gem'] },
  nebula_cat:    { body: '#7C5CFF', dark: '#4527C9', belly: '#B9A8FF', ears: 'cat', inner: '#FF9AD5', extra: ['stars'] },
  prism_unicorn: { body: '#FBF7FF', dark: '#D3C4F2', belly: '#FFFFFF', ears: 'cat', inner: '#FFC4E8', extra: ['mane', 'horn'] },
  glitch_slime:  { body: '#38E1F5', dark: '#0A8FB0', belly: '#B9F7FF', ears: 'none', shape: 'slime', extra: ['antenna1', 'pixels'] },
  shadow_wolf:   { body: '#433F6E', dark: '#221F3D', belly: '#6A65A0', ears: 'wolf', inner: '#8B5CF6', eye: '#C4B5FD', extra: ['glowEyes'] },
  void_axolotl:  { body: '#8B5CF6', dark: '#4C1D95', belly: '#C4B5FD', ears: 'gills', earColor: '#F472B6', extra: ['stars'] },
  storm_dragon:  { body: '#3B82F6', dark: '#1D3FB8', belly: '#C3DBFF', ears: 'horns', extra: ['wingsDragon', 'bolt'] },
};

const star4 = (x, y, r, fill, op = 1) =>
  `<path d="M${x} ${y - r}Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y}Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r}Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y}Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}" opacity="${op}"/>`;

export function petSVG(species, { rarity = 1, cls = '' } = {}) {
  const v = PETS[species] || PETS.nebula_cat;
  const g = nid('pg'), cp = nid('pc'), hg = nid('ph');
  const x = new Set(v.extra || []);
  const eye = v.eye || '#1B1530';
  const slime = v.shape === 'slime';
  const bodyShape = slime
    ? 'M18 102 Q14 54 60 30 Q106 54 102 102 Q96 110 88 104 Q82 112 74 104 Q60 112 46 104 Q36 112 30 104 Q22 110 18 102Z'
    : 'M60 28 C88 28 102 48 102 70 C102 94 84 106 60 106 C36 106 18 94 18 70 C18 48 32 28 60 28Z';
  let back = '', front = '', top = '';

  // wings / behind-body parts
  if (x.has('wingsBee')) back += `<ellipse cx="24" cy="50" rx="16" ry="10" transform="rotate(-30 24 50)" fill="#fff" opacity=".75"/><ellipse cx="96" cy="50" rx="16" ry="10" transform="rotate(30 96 50)" fill="#fff" opacity=".75"/>`;
  if (x.has('wingsOwl')) back += `<ellipse cx="20" cy="72" rx="10" ry="20" transform="rotate(20 20 72)" fill="${v.dark}"/><ellipse cx="100" cy="72" rx="10" ry="20" transform="rotate(-20 100 72)" fill="${v.dark}"/>`;
  if (x.has('wingsDragon')) back += `<path d="M26 58 L2 34 L10 56 L0 62 L14 70 L8 80 L28 76Z" fill="${v.dark}"/><path d="M94 58 L118 34 L110 56 L120 62 L106 70 L112 80 L92 76Z" fill="${v.dark}"/>`;

  // ears
  const tri = (pts, fill) => `<polygon points="${pts}" fill="${fill}" stroke="${fill}" stroke-width="4" stroke-linejoin="round"/>`;
  switch (v.ears) {
    case 'cat': back += tri('30,46 30,14 54,32', v.body) + tri('90,46 90,14 66,32', v.body) + tri('34,40 34,22 48,32', v.inner) + tri('86,40 86,22 72,32', v.inner); break;
    case 'fox': back += tri('28,48 24,6 54,30', v.body) + tri('92,48 96,6 66,30', v.body) + tri('32,40 30,16 48,30', v.inner) + tri('88,40 90,16 72,30', v.inner); break;
    case 'wolf': back += tri('28,46 32,8 54,30', v.body) + tri('92,46 88,8 66,30', v.body) + tri('33,38 35,18 48,30', v.inner) + tri('87,38 85,18 72,30', v.inner); break;
    case 'bunny': back += `<ellipse cx="42" cy="20" rx="9" ry="24" transform="rotate(-12 42 20)" fill="${v.body}"/><ellipse cx="78" cy="20" rx="9" ry="24" transform="rotate(12 78 20)" fill="${v.body}"/><ellipse cx="42" cy="22" rx="4.5" ry="17" transform="rotate(-12 42 22)" fill="${v.inner}"/><ellipse cx="78" cy="22" rx="4.5" ry="17" transform="rotate(12 78 22)" fill="${v.inner}"/>`; break;
    case 'bear': back += `<circle cx="32" cy="36" r="12" fill="${v.earColor}"/><circle cx="88" cy="36" r="12" fill="${v.earColor}"/>`; break;
    case 'tufts': back += tri('34,40 28,16 50,32', v.dark) + tri('86,40 92,16 70,32', v.dark); break;
    case 'horns': back += `<path d="M38 36 Q30 18 36 6 Q40 22 50 30Z" fill="#FDE68A"/><path d="M82 36 Q90 18 84 6 Q80 22 70 30Z" fill="#FDE68A"/>`; break;
    case 'gills': back += [-1, 1].map((s) => [0, 1, 2].map((i) => `<ellipse cx="${60 + s * (40 + i * 2)}" cy="${48 + i * 12}" rx="12" ry="5" transform="rotate(${s * (-30 + i * 25)} ${60 + s * (40 + i * 2)} ${48 + i * 12})" fill="${v.earColor}"/>`).join('')).join(''); break;
  }
  if (x.has('mane')) back += ['#FFB3D9', '#B9A8FF', '#93C5FD', '#86EFAC'].map((c, i) => `<circle cx="${40 + i * 8}" cy="${32 - (i % 2) * 3}" r="8" fill="${c}"/>`).join('');

  // body decorations (clipped to the body)
  let deco = '';
  if (x.has('stripes')) deco += `<rect x="0" y="74" width="120" height="9" fill="#3B2A10" opacity=".85"/><rect x="0" y="92" width="120" height="9" fill="#3B2A10" opacity=".85"/>`;
  if (x.has('stars')) deco += star4(30, 84, 4, '#fff', 0.8) + star4(92, 52, 3, '#fff', 0.7) + star4(88, 90, 2.5, '#fff', 0.6) + star4(34, 50, 2, '#fff', 0.6);
  if (x.has('pixels')) deco += `<rect x="28" y="86" width="6" height="6" fill="#fff" opacity=".5"/><rect x="86" y="56" width="5" height="5" fill="#fff" opacity=".45"/><rect x="80" y="92" width="4" height="4" fill="#A78BFA" opacity=".8"/>`;

  // face
  if (x.has('patches')) front += `<ellipse cx="45" cy="64" rx="11" ry="13" transform="rotate(20 45 64)" fill="#2C2840"/><ellipse cx="75" cy="64" rx="11" ry="13" transform="rotate(-20 75 64)" fill="#2C2840"/>`;
  const eyeFill = x.has('glowEyes') ? eye : eye;
  front += `<ellipse cx="46" cy="64" rx="7" ry="8.5" fill="${eyeFill}"/><ellipse cx="74" cy="64" rx="7" ry="8.5" fill="${eyeFill}"/>`;
  if (x.has('glowEyes')) front += `<ellipse cx="46" cy="64" rx="9" ry="10.5" fill="${eye}" opacity=".25"/><ellipse cx="74" cy="64" rx="9" ry="10.5" fill="${eye}" opacity=".25"/>`;
  front += `<circle cx="48.5" cy="60.5" r="2.6" fill="#fff"/><circle cx="76.5" cy="60.5" r="2.6" fill="#fff"/><circle cx="44" cy="67" r="1.2" fill="#fff" opacity=".8"/><circle cx="72" cy="67" r="1.2" fill="#fff" opacity=".8"/>`;
  front += `<ellipse cx="36" cy="76" rx="6" ry="3.5" fill="#FF6FA0" opacity=".45"/><ellipse cx="84" cy="76" rx="6" ry="3.5" fill="#FF6FA0" opacity=".45"/>`;
  front += x.has('beak')
    ? `<path d="M55 72 L65 72 L60 80Z" fill="#FDBA4D"/>`
    : `<path d="M54 75 Q57 78.5 60 75 Q63 78.5 66 75" fill="none" stroke="${v.dark}" stroke-width="2" stroke-linecap="round"/>`;
  if (v.ears === 'floppy') front += `<ellipse cx="22" cy="58" rx="9" ry="18" transform="rotate(18 22 58)" fill="${v.earColor}"/><ellipse cx="98" cy="58" rx="9" ry="18" transform="rotate(-18 98 58)" fill="${v.earColor}"/>`;
  if (x.has('bolt')) front += `<path d="M62 84 L54 96 L60 96 L56 106 L68 92 L62 92 L66 84Z" fill="#FACC15"/>`;

  // on top of head
  if (x.has('flame')) top += `<path d="M60 8 C70 18 72 26 66 32 C64 26 60 24 58 22 C58 28 54 30 52 32 C48 24 52 14 60 8Z" fill="#FFB020"/><path d="M60 18 C64 24 64 28 61 31 C60 28 58 27 57 26 C56 29 55 30 55 31 C53 26 56 21 60 18Z" fill="#FFE07A"/>`;
  if (x.has('antenna')) top += `<path d="M50 32 Q44 16 38 12" stroke="#3B2A10" stroke-width="2.5" fill="none"/><path d="M70 32 Q76 16 82 12" stroke="#3B2A10" stroke-width="2.5" fill="none"/><circle cx="38" cy="12" r="4" fill="#3B2A10"/><circle cx="82" cy="12" r="4" fill="#3B2A10"/>`;
  if (x.has('antenna1')) top += `<path d="M60 32 L60 14" stroke="${v.dark}" stroke-width="3"/><rect x="54" y="6" width="12" height="10" rx="2" fill="#A78BFA"/>`;
  if (x.has('horn')) top += `<defs><linearGradient id="${hg}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FACC15"/><stop offset=".5" stop-color="#F472B6"/><stop offset="1" stop-color="#93C5FD"/></linearGradient></defs><path d="M53 32 L60 2 L67 32Z" fill="url(#${hg})"/>`;
  if (x.has('gem')) top += `<path d="M60 34 L66 41 L60 48 L54 41Z" fill="#E0FFFB" stroke="#0F9C8C" stroke-width="1.5"/>`;

  // rarity accessories
  if (rarity === 2) top += star4(100, 24, 7, '#7DD3FC') + star4(16, 36, 4, '#C4B5FD');
  if (rarity >= 3) top += `<path d="M40 28 L44 12 L52 22 L60 6 L68 22 L76 12 L80 28Z" fill="#FACC15" stroke="#B7791F" stroke-width="1.5" stroke-linejoin="round"/><circle cx="60" cy="18" r="2.5" fill="#F472B6"/>` + star4(104, 30, 6, '#FDE68A') + star4(14, 44, 4, '#FDE68A');

  return `<svg class="pet-svg ${cls}" viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <radialGradient id="${g}" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="${v.body}"/><stop offset="1" stop-color="${v.dark}"/></radialGradient>
    <clipPath id="${cp}"><path d="${bodyShape}"/></clipPath>
  </defs>
  <ellipse cx="60" cy="110" rx="32" ry="5" fill="#000" opacity=".35"/>
  ${back}
  ${slime ? '' : `<ellipse cx="44" cy="104" rx="10" ry="6" fill="${v.dark}"/><ellipse cx="76" cy="104" rx="10" ry="6" fill="${v.dark}"/>`}
  <path d="${bodyShape}" fill="url(#${g})"/>
  <g clip-path="url(#${cp})"><ellipse cx="60" cy="92" rx="26" ry="18" fill="${v.belly}" opacity=".85"/>${deco}</g>
  ${front}${top}
</svg>`;
}

/* ---------- brand ---------- */
export function logoMark(size = 36) {
  const a = nid('lg'), b = nid('lg');
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" class="logo-mark">
  <defs>
    <linearGradient id="${a}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A78BFA"/><stop offset="1" stop-color="#8B5CF6"/></linearGradient>
    <linearGradient id="${b}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#60A5FA"/><stop offset="1" stop-color="#2563EB"/></linearGradient>
  </defs>
  <path d="M24 3 L43 13.5 L24 24 L5 13.5Z" fill="#C4B5FD"/>
  <path d="M5 13.5 L24 24 L24 45 L5 34.5Z" fill="url(#${a})"/>
  <path d="M43 13.5 L24 24 L24 45 L43 34.5Z" fill="url(#${b})"/>
  <ellipse cx="24" cy="13.5" rx="3.2" ry="1.9" fill="#fff"/>
  <circle cx="11" cy="22" r="2" fill="#fff" opacity=".95"/><circle cx="18" cy="35" r="2" fill="#fff" opacity=".95"/>
  <circle cx="30" cy="35" r="2" fill="#fff" opacity=".95"/><circle cx="37" cy="22" r="2" fill="#fff" opacity=".95"/><circle cx="33.5" cy="28.5" r="2" fill="#fff" opacity=".95"/>
</svg>`;
}

export function gemIcon(size = 18) {
  const g = nid('gm');
  return `<svg class="gem-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
  <defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C4B5FD"/><stop offset=".5" stop-color="#8B5CF6"/><stop offset="1" stop-color="#3B82F6"/></linearGradient></defs>
  <path d="M6 3 H18 L23 9 L12 22 L1 9Z" fill="url(#${g})"/>
  <path d="M6 3 L9 9 L12 3 L15 9 L18 3 M1 9 H23 M9 9 L12 22 L15 9" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>
</svg>`;
}

/* ---------- icons (stroke style) ---------- */
const ICONS = {
  home: 'M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  games: 'M6 9h4M8 7v4M15 10h.01M18 8h.01M7 5h10a5 5 0 0 1 5 5v1a5 5 0 0 1-9 3h-2a5 5 0 0 1-9-3v-1a5 5 0 0 1 5-5z',
  upgrade: 'M12 19V5M5 12l7-7 7 7',
  inventory: 'M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM8 8V6a4 4 0 0 1 8 0v2M10 13h4',
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  flame: 'M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-3 3 0-2-1-4-3-6 0 4-4 6-4 12 0 4 3 7 7 7z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  egg: 'M12 3c-4 0-7 6-7 11a7 7 0 0 0 14 0c0-5-3-11-7-11z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z',
  paw: 'M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM19 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 12c-3 0-5 4-5 6a2 2 0 0 0 3 1.5 4 4 0 0 1 4 0A2 2 0 0 0 17 18c0-2-2-6-5-6z',
  gem: 'M6 3h12l4 6-10 12L2 9z M2 9h20',
  sparkle: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6',
  rocket: 'M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2M14 4c3-2 6-1 6-1s1 3-1 6l-6 6-5-5zM9 10H5l-2 3 4 1M14 15v4l-3 2-1-4',
  medal: 'M8 3h8l-2 6h-4zM12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 13v4',
  magnet: 'M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3zM6 7h4M14 7h4',
  backpack: 'M6 9a6 6 0 0 1 12 0v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM9 3.5V5M15 3.5V5M9 14h6v4H9z',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  check: 'M5 12l5 5L20 7',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7S10 3 8 3a2 2 0 0 0 0 4M12 7s2-4 4-4a2 2 0 0 1 0 4',
  play: 'M7 4l13 8-13 8z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  sell: 'M3 12l9-9h9v9l-9 9zM16 8h.01',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
  chevron: 'M6 9l6 6 6-6',
  wallet: 'M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7l11-3v3M16 13.5h.01',
  sort: 'M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  dice: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01',
  coin: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM10 9v6M14 9v6M10 12h4',
  bomb: 'M10.5 21a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15.5 9l2-2M17.5 7l1-1M20 3v2M22 5h-2M19.5 4.5l1-1',
  cards: 'M4 6.5 12 4l4 14-8 2.5zM15 4.3l3.6-.8a1 1 0 0 1 1.2.8l2.1 11.5M8 10h.01',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
};
export const icon = (name, size = 20) =>
  `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ICONS.star}"/></svg>`;

/* ---------- game artwork ---------- */
const TALL_X = { dice: 70, coinflip: 70, upgrader: 70, mines: 70, blackjack: 70, hatch: 70 };
/** Game artwork. `tall` crops it for portrait cards (Top Games). */
export function gameArt(id, { tall = false } = {}) {
  const bg = nid('ga'), gl = nid('gl'), c1 = nid('gc');
  const vb = tall ? `${TALL_X[id] ?? 70} -20 260 347` : '0 0 400 240';
  const frame = (inner, from, to) => `<svg class="game-art ${tall ? 'tall' : ''}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <radialGradient id="${bg}" cx=".5" cy=".35" r=".9"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></radialGradient>
    <filter id="${gl}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <linearGradient id="${c1}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C4B5FD"/><stop offset="1" stop-color="#3B82F6"/></linearGradient>
  </defs>
  <rect x="0" y="-60" width="400" height="460" fill="url(#${bg})"/>${inner}</svg>`;
  const grid = Array.from({ length: 9 }, (_, i) => `<path d="M${i * 50} 0V240M0 ${i * 30}H400" stroke="#fff" stroke-opacity=".04"/>`).join('');
  const cube = (x, y, w, top, left, right, pips) => {
    const h = w * 0.5;
    const pts = (arr) => arr.map(([a, b]) => `${x + a},${y + b}`).join(' ');
    const dots = (pips || []).map(([px, py]) => `<ellipse cx="${x + px * w}" cy="${y + py * w}" rx="${w * 0.07}" ry="${w * 0.08}" fill="#fff"/>`).join('');
    return `<g filter="url(#${gl})"><polygon points="${pts([[0, h / 2], [w / 2, 0], [w, h / 2], [w / 2, h]])}" fill="${top}"/>
      <polygon points="${pts([[0, h / 2], [w / 2, h], [w / 2, h + w * 0.62], [0, h / 2 + w * 0.62]])}" fill="${left}"/>
      <polygon points="${pts([[w, h / 2], [w / 2, h], [w / 2, h + w * 0.62], [w, h / 2 + w * 0.62]])}" fill="${right}"/>${dots}</g>`;
  };
  const chip = (cx, cy, r, face, ring, letter, ink) => `<g filter="url(#${gl})">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${face}"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.86}" fill="none" stroke="${ring}" stroke-width="${r * 0.16}" stroke-dasharray="${r * 0.32} ${r * 0.22}"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="${ring}"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.52}" fill="${face}" stroke="${ring}" stroke-width="${r * 0.05}" stroke-dasharray="${r * 0.1} ${r * 0.08}"/>
    <text x="${cx}" y="${cy + r * 0.2}" text-anchor="middle" font-family="Sora, sans-serif" font-weight="800" font-size="${r * 0.62}" fill="${ink}">${letter}</text></g>`;
  const card = (x, y, rot, rank, suit, color) => `<g transform="translate(${x} ${y}) rotate(${rot})" filter="url(#${gl})">
    <rect x="-46" y="-64" width="92" height="128" rx="10" fill="#F8F7FF" stroke="#1B1530" stroke-width="3"/>
    <text x="-34" y="-36" font-family="Sora, sans-serif" font-weight="800" font-size="24" fill="${color}">${rank}</text>
    <text x="-33" y="-14" font-size="18" fill="${color}">${suit}</text>
    <text x="0" y="30" text-anchor="middle" font-size="58" fill="${color}">${suit}</text></g>`;
  switch (id) {
    case 'dice':
      return frame(`
      ${cube(108, 72, 44, '#FCA5A5', '#EF4444', '#B91C1C', [[0.5, 0.25]])}
      ${cube(236, 54, 40, '#C4B5FD', '#8B5CF6', '#6D28D9', [[0.35, 0.25], [0.65, 0.25]])}
      ${cube(140, 92, 96, '#6EE7B7', '#10B981', '#047857', [[0.32, 0.25], [0.68, 0.25], [0.5, 0.14], [0.5, 0.36]])}
      ${cube(232, 84, 82, '#FDBA74', '#F97316', '#C2410C', [[0.5, 0.25]])}
      ${star4(96, 70, 7, '#FACC15')}${star4(320, 160, 6, '#fff', 0.8)}`, '#2B1A5C', '#0B0B12');
    case 'coinflip':
      return frame(`
      <ellipse cx="200" cy="206" rx="120" ry="12" fill="#000" opacity=".35"/>
      ${chip(176, 122, 74, '#16131F', '#F4F1FF', 'H', '#F4F1FF')}
      ${chip(276, 96, 44, '#2563EB', '#DBEAFE', 'T', '#DBEAFE')}
      ${star4(110, 64, 8, '#FACC15')}${star4(318, 170, 6, '#fff', 0.8)}`, '#1B2A66', '#0B0B12');
    case 'upgrader':
      return frame(`
      <path d="M274 160 L274 96 L250 96 L292 44 L334 96 L310 96 L310 160Z" fill="#FACC15" filter="url(#${gl})"/>
      <svg x="96" y="60" width="160" height="160" viewBox="0 0 120 120">${petSVG('glitch_slime', { rarity: 2 }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>
      <svg x="226" y="136" width="70" height="70" viewBox="0 0 120 120">${petSVG('sunny_bee', { rarity: 1 }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>
      ${star4(108, 70, 7, '#C4B5FD')}`, '#2A1660', '#0B0B12');
    case 'mines':
      return frame(`
      <ellipse cx="200" cy="206" rx="120" ry="12" fill="#000" opacity=".35"/>
      <g filter="url(#${gl})"><circle cx="262" cy="118" r="54" fill="#1E1B3A"/><circle cx="246" cy="100" r="14" fill="#fff" opacity=".18"/>
        <rect x="270" y="56" width="22" height="16" rx="4" transform="rotate(30 281 64)" fill="#4B4870"/>
        <path d="M290 54 Q300 36 312 40" stroke="#B7A57A" stroke-width="4" fill="none"/></g>
      ${star4(316, 38, 12, '#FB923C')}${star4(316, 38, 6, '#FDE68A')}
      <g filter="url(#${gl})"><path d="M110 96 L140 70 L208 70 L238 96 L174 176Z" fill="#38BDF8"/>
        <path d="M110 96 L238 96 M140 70 L156 96 L174 70 L192 96 L208 70 M156 96 L174 176 L192 96" stroke="#E0F2FE" stroke-opacity=".7" stroke-width="2" fill="none"/>
        <path d="M110 96 L140 70 L156 96Z" fill="#BAE6FD" opacity=".8"/></g>`, '#13285A', '#0B0B12');
    case 'blackjack':
      return frame(`
      <ellipse cx="200" cy="210" rx="110" ry="12" fill="#000" opacity=".35"/>
      ${card(160, 128, -10, 'A', '♠', '#1B1530')}
      ${card(244, 112, 10, 'K', '♥', '#E11D48')}
      ${star4(316, 54, 8, '#FACC15')}${star4(96, 176, 6, '#fff', 0.7)}`, '#2B1650', '#0B0B12');
    case 'hatch':
      return frame(`
      <ellipse cx="200" cy="206" rx="120" ry="14" fill="#000" opacity=".35"/>
      <g opacity=".75"><path d="M110 120c-20 0-34 34-34 56a34 34 0 0 0 68 0c0-22-14-56-34-56z" fill="#5EEAD4"/></g>
      <g opacity=".75"><path d="M290 120c-20 0-34 34-34 56a34 34 0 0 0 68 0c0-22-14-56-34-56z" fill="#F472B6"/></g>
      <g filter="url(#${gl})"><path d="M200 40c-32 0-54 56-54 92a54 54 0 0 0 108 0c0-36-22-92-54-92z" fill="url(#${c1})"/></g>
      <path d="M152 132 l16 -10 14 12 16 -12 16 12 14 -12 18 10" stroke="#fff" stroke-width="3" fill="none" stroke-linejoin="round" opacity=".85"/>
      ${star4(260, 60, 10, '#FACC15')}${star4(140, 70, 6, '#fff', 0.8)}${star4(250, 170, 5, '#fff', 0.7)}`, '#1E1A4F', '#0B0B12');
  }
  return frame('', '#1a1a2e', '#0B0B12');
}

export const SPECIES_IDS = Object.keys(PETS);
