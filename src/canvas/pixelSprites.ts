/**
 * Procedural pixel-art sprite engine.
 * Generates crisp 16x16 / 20x20 pixel sprites cached as data URLs & canvases
 * so every OctoJoker, Blind icon, Ink bottle, Star Core, and sea creature
 * has a distinct hand-crafted pixel identity with zero external asset bloat.
 */

type PixelPalette = Record<string, string>;

function renderMatrixToCanvas(grid: string[], palette: PixelPalette, scale = 4): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas;
}

// Base 16x16 cute octopus silhouette templates (variations for silhouette diversity)
const OCTO_CLASSIC = [
  '.....oooooo.....',
  '...ooBBBBBBoo...',
  '..oBBhBBBBBBBo..',
  '..oBhhBBBBBBBo..',
  '.oBBBBBBBBBBBBo.',
  '.oBBewBBBBweBBo.',
  '.oBBekBBBBkeBBo.',
  '.oBBBBBBBBBBBBo.',
  '..oBBBBmmBBBBo..',
  '..ooBBBBBBBBoo..',
  '.oBBooBBBBooBBo.',
  'oBBBo.oBBo.oBBBo',
  'oBo.oBBo.oBBo.oB',
  '.o..oBo...oBo..o',
  '....oo.....oo...',
  '................',
];

const OCTO_CTHULHU = [
  '.....oooooo.....',
  '.oo.oBBBBBBoo.oo',
  'oWWooBBBBBBooWWo',
  'oWWWoBBBBBBWoWWo',
  '.oWWoBByyBBoWWo.',
  '..ooBBekkeBBoo..',
  '...oBBBBBBBBo...',
  '..oBBdBBBBdBBo..',
  '.oBBdBdBBdBdBBo.',
  'oBBoBdBddBdBoBBo',
  'oBo.oBddddBo.oBo',
  '.o..oBddBddo..o.',
  '...oBoBBoBBo....',
  '...oo.oo.oo.....',
  '................',
  '................',
];

const OCTO_SQUIDWARD = [
  '....oooooooo....',
  '...oBBBBBBBBo...',
  '..oBBhBBBBBBBo..',
  '..oBBBBBBBBBBBo.',
  '..oBBwwBBwwBBo..',
  '..oBBwkBBwkBBo..',
  '...oBBBnBBBBBo..',
  '....oBBnnBBBo...',
  '...ooBBBBBBoo...',
  '..oBBoBBBBooBBo.',
  '.oBB.oTTTTTo.BBo',
  '.oB..oTTTTTo..Bo',
  '..o.oBBo.oBBo.o.',
  '....oBo...oBo...',
  '....oo.....oo...',
  '................',
];

const OCTO_VIKING = [
  '.oo..........oo.',
  'oWWo.oooooo.oWWo',
  '.oWWoHHHHHHoWWo.',
  '..ooHHHHHHHHoo..',
  '..oBBBBBBBBBBo..',
  '.oBBByyBBByyBBo.',
  '.oBBBykBBBykBBo.',
  '.oBBBBBBBBBBBBo.',
  '..oBBBBmmBBBBo..',
  '.oBBoBBBBBBooBBo',
  'oBBBo.oBBo.oBBBo',
  'oBo.oBBo.oBBo.oB',
  '.o..oBo...oBo..o',
  '....oo.....oo...',
  '................',
  '................',
];

const OCTO_BURGER = [
  '....oooooooo....',
  '..ooUUUUUUUUoo..',
  '.oUUhUUhUUhUUUo.',
  '.oUUUUUUUUUUUUo.',
  'oGGGGGGGGGGGGGG.',
  'oRRRRRRRRRRRRRRo',
  'oBBBBBBBBBBBBBB.',
  '.oBBeBBBBBeBBBo.',
  '.oBBBBmmmBBBBBo.',
  '.oUUUUUUUUUUUUo.',
  '..ooUUUUUUUUoo..',
  '.oBBooBBBBooBBo.',
  '.oBo..oBBo..oBo.',
  '..o...oooo...o..',
  '................',
  '................',
];

const OCTO_GHOST = [
  '....oooooooo....',
  '..oohhhhhhhhoo..',
  '.ohhhBBBBBBhhho.',
  'oBhhBBBBBBBBhhBo',
  '.oBBBBBBBBBBBBo.',
  '..oBBeBBBBBeBBo.',
  '..oBBkBBBBBkBBo.',
  '..oBBBBBBBBBBBo.',
  '..oBBdddddddBBo.',
  '..oBdddddddddBo.',
  '...oBdddddddBo..',
  '....oBdddddBo...',
  '.....oBdddBo....',
  '......ooooo.....',
  '................',
  '................',
];

const OCTO_LANTERN = [
  '..........oo....',
  '.....oooo.oYo...',
  '...ooBBBBooYo...',
  '..oBBhBBBBBo....',
  '.oBBBBBBBBBBBo..',
  '.oBBewBBBBweBBo.',
  '.oBBekBBBBkeBBo.',
  '.oBBBBBBBBBBBBo.',
  '..oBBBBmmBBBBo..',
  '..ooBBBBBBBBoo..',
  '.oBBooBBBBooBBo.',
  'oBBBo.oBBo.oBBBo',
  'oBo.oBBo.oBBo.oB',
  '.o..oBo...oBo..o',
  '....oo.....oo...',
  '................',
];

const OCTO_CROWN = [
  '....o..oo..o....',
  '...oYooYYooYo...',
  '...oYYYYYYYYo...',
  '...ooBBBBBBoo...',
  '..oBBhBBBBBBBo..',
  '.oBBBBBBBBBBBBo.',
  '.oBBewBBBBweBBo.',
  '.oBBekBBBBkeBBo.',
  '.oBBBBBBBBBBBBo.',
  '..oBBBBmmBBBBo..',
  '.oBBooBBBBooBBo.',
  'oBBBo.oBBo.oBBBo',
  'oBo.oBBo.oBBo.oB',
  '.o..oBo...oBo..o',
  '....oo.....oo...',
  '................',
];

const OCTO_PEARL = [
  '.....oooooo.....',
  '...ooBBBBBBoo...',
  '..oBBhBBBBBBBo..',
  '.oBBBBBBBBBBBBo.',
  '.oBBewBBBBweBBo.',
  '.oBBekBBBBkeBBo.',
  '.oBBBBBBBBBBBBo.',
  '..oBBBBmmBBBBo..',
  '.oBBoBBBBBBooBBo',
  'oBBBo.oWWo.oBBBo',
  'oBo.oBWWWWBo.oBo',
  '.o..oBoWWoBo..o.',
  '....oBo..oBo....',
  '....oo....oo....',
  '................',
  '................',
];

const OCTO_TAKOYAKI = [
  '...........oo...',
  '....oooooo.oKo..',
  '..ooBBBBBBooKo..',
  '.oBSSSSSSSSSSBo.',
  '.oBShhBBBBShSBo.',
  'oBBhBBBBBBBBBBBo',
  'oBBewBBBBBBweBBo',
  'oBBekBBBBBBkeBBo',
  'oBBBBBBmmBBBBBBo',
  '.oBBBBBBBBBBBBo.',
  '..ooBBBBBBBBoo..',
  '.oBBooBBBBooBBo.',
  '..oBo.oBBo.oBo..',
  '...o..oooo..o...',
  '................',
  '................',
];

const OCTO_JELLY = [
  '....oooooooo....',
  '..ooBBBBBBBBoo..',
  '.oBBhhBBBBBBhBo.',
  'oBBhBBBBBBBBBBBo',
  'oBBBeBBBBBBBeBBo',
  'oBBBBBBBBBBBBBBo',
  'oBBBBddddBBBBBB.',
  '.ooBBdBBdBBdBoo.',
  '..o..o..o..o..o.',
  '..o.o..o..o..o..',
  '...o..o..o..o...',
  '..o..o..o..o....',
  '...o..o...o.....',
  '....o.....o.....',
  '................',
  '................',
];

const INK_BOTTLE = [
  '......oooo......',
  '.....oCCCCo.....',
  '.....oCCCCo.....',
  '......oGGoo.....',
  '.....oGGGGGo....',
  '....oGwwwwGo....',
  '...oGwBBBBwGo...',
  '...oGBBBBBhGo...',
  '...oGBBBBBhGo...',
  '...oGBBBBBdGo...',
  '...oGBBBBBdGo...',
  '...oGddddddGo...',
  '....oGGGGGGoo...',
  '.....oooooo.....',
  '................',
  '................',
];

const STAR_CORE = [
  '......oooo......',
  '....ooGGGGoo....',
  '...oGGBBBBGGoo..',
  '..oGBBBhBBBBGo..',
  '.oGBBhWhhBBBBGo.',
  '.oGBBWWWWBBBBGo.',
  'oGBhWWWWWWBhBBGo',
  'oGBBWWWWWWBBBBGo',
  'oGBBBWWWWBBBBBGo',
  '.oGBBBWWBBBBBGo.',
  '.oGBBBBBBBddBGo.',
  '..oGBBBddddBGo..',
  '...oGGddddGGo...',
  '....ooGGGGoo....',
  '......oooo......',
  '................',
];

const BLIND_SMALL = [
  '......oooo......',
  '.....oGGGGoo....',
  '....oGhhGGGo....',
  '....oGGGGo......',
  '.....ooGGGo.....',
  '.......oGGGo....',
  '......oGGGGo....',
  '.....oGGhGGo....',
  '.....oGGGGo.....',
  '.....oGGddo.....',
  '.....oGddo......',
  '.....oooo.......',
  '................',
  '................',
  '................',
  '................',
];

const BLIND_BIG = [
  '..ooo......ooo..',
  '.oBBBo....oBBBo.',
  '.oBhBBo..oBBhBo.',
  '..oBBBBo.oBBBo..',
  '...oBBBBBBBBo...',
  '....ooBBBBoo....',
  '.....oBBBBBo....',
  '.....oBBhBBo....',
  '.....oBBdBBo....',
  '.....oBBdBBo....',
  '.....oBddBo.....',
  '.....oooooo.....',
  '................',
  '................',
  '................',
  '................',
];

const COIN_SPRITE = [
  '.....oooooo.....',
  '...ooYYYYYYoo...',
  '..oYYhhYYYYYYo..',
  '.oYYhYYWWYYYYYo.',
  '.oYYYYWWWWYYYYo.',
  'oYYYYYWWWWYYYYYo',
  'oYYYYWWYYWWYYYYo',
  'oYYYYWWYYWWYYYYo',
  'oYYYYYWWWWYYYYYo',
  '.oYYYYWWWWYYYYo.',
  '.oYYYYYWWYYddYo.',
  '..oYYYYYYYddYo..',
  '...ooYYYYddoo...',
  '.....oooooo.....',
  '................',
  '................',
];

const MINI_GHOST_SPRITE = [
  '.....oooooo.....',
  '...ooWWWWWWoo...',
  '..oWWWWWWWWWWo..',
  '.oWWWWWBBWWWWWo.',
  '.oWWkkWWWWkkWWo.',
  '.oWWkkWWWWkkWWo.',
  '.oWWWWWWWWWWWWo.',
  '.oWWWWBBBBWWWWo.',
  '.oWWBBBBBBBBWWo.',
  '.oWBBBBBBBBBBWo.',
  '.oWBoWBBBoWBBo..',
  '..oo..ooo..oo...',
  '................',
  '................',
  '................',
  '................',
];

const EYEBALL_SPRITE = [
  '.....oooooo.....',
  '...ooWWWWWWoo...',
  '..oWRWWWWWWWRo..',
  '.oWWWWGGGGWWWWo.',
  '.oWWWGgGGgGWWWo.',
  '.oWWWGgkkGGWWWo.',
  '.oWWWGgGGgGWWWo.',
  '.oWWWWGGGGWWWWo.',
  '..oWWRWWWWWRWo..',
  '...ooWWWWWWoo...',
  '.....ooRooo.....',
  '.......oRo......',
  '........oRo.....',
  '.......oRo......',
  '........o.......',
  '................',
];

const CARD_BACK_OCTO = [
  '....oooooo....',
  '..ooBBBBBBoo..',
  '.oBBBBBBBBBB..',
  '.oBBkkBBkkBBo.',
  '.oBBBBBBBBBB..',
  '..oBBBBBBBBo..',
  '.oBBoBBBBooBo.',
  'oBBo.oBBo.oBBo',
  'oo...oooo...oo',
  '..............',
];

interface SpriteSpec {
  grid: string[];
  palette: PixelPalette;
}

const SPRITE_SPECS: Record<string, SpriteSpec> = {
  // 24 OctoJoker Sprites
  octo_squidward: {
    grid: OCTO_SQUIDWARD,
    palette: { o: '#0b1420', B: '#7ab8a8', h: '#a8ded0', w: '#f7f3d0', k: '#111827', n: '#5e9b8b', T: '#8c5332' },
  },
  octo_kanaloa: {
    grid: OCTO_LANTERN,
    palette: { o: '#09142b', B: '#2f65c7', h: '#6ea4ff', e: '#ffffff', w: '#ffffff', k: '#0c162c', m: '#ff8da1', Y: '#ffaa44' },
  },
  octo_burger: {
    grid: OCTO_BURGER,
    palette: { o: '#19120b', U: '#d99b43', h: '#f6d186', G: '#43b559', R: '#d94848', B: '#7c4324', e: '#18141c', m: '#f7e4c3' },
  },
  octo_pearl: {
    grid: OCTO_PEARL,
    palette: { o: '#1f0b10', B: '#cf483c', h: '#f58478', e: '#ffffff', w: '#ffffff', k: '#14141e', m: '#ffd3c4', W: '#e9f6ff' },
  },
  octo_orange: {
    grid: OCTO_CLASSIC,
    palette: { o: '#211009', B: '#de7731', h: '#ffb266', e: '#ffffff', w: '#ffffff', k: '#1a1110', m: '#fff0d6' },
  },
  octo_cthulhu: {
    grid: OCTO_CTHULHU,
    palette: { o: '#081812', B: '#356b49', d: '#234a32', W: '#5c4178', y: '#f5d247', e: '#f5d247', k: '#111827' },
  },
  octo_viking: {
    grid: OCTO_VIKING,
    palette: { o: '#170d0a', B: '#693425', H: '#7c8ba1', W: '#f3f4f6', y: '#f7d559', k: '#1b1414', m: '#f2c1ae' },
  },
  octo_ghost: {
    grid: OCTO_GHOST,
    palette: { o: '#0d2247', h: '#a5e3ff', B: '#4fa4ff', d: '#2d68d6', e: '#ffffff', k: '#0c1b3a' },
  },
  octo_lantern: {
    grid: OCTO_LANTERN,
    palette: { o: '#0b1630', B: '#3678e3', h: '#85baff', e: '#ffffff', w: '#ffffff', k: '#0f172a', m: '#99f6e4', Y: '#5ce1e6' },
  },
  octo_heart: {
    grid: OCTO_CLASSIC,
    palette: { o: '#260812', B: '#d93b60', h: '#ff85a2', e: '#ffffff', w: '#ffffff', k: '#1e0a16', m: '#ffd1dc' },
  },
  octo_kelp: {
    grid: OCTO_CLASSIC,
    palette: { o: '#071c12', B: '#2f9959', h: '#78e09e', e: '#ffffff', w: '#ffffff', k: '#0d2117', m: '#c9ffd9' },
  },
  octo_inkking: {
    grid: OCTO_CROWN,
    palette: { o: '#06070d', B: '#343a52', h: '#636c8f', e: '#f8fafc', w: '#f8fafc', k: '#080b14', m: '#94a3b8', Y: '#d4d9e8' },
  },
  octo_takoyaki: {
    grid: OCTO_TAKOYAKI,
    palette: { o: '#241407', B: '#e09e48', h: '#f7d38b', S: '#6b3416', e: '#ffffff', w: '#ffffff', k: '#1a110a', m: '#ff9090', K: '#d94848' },
  },
  octo_twin: {
    grid: OCTO_CLASSIC,
    palette: { o: '#160d2b', B: '#8b5cf6', h: '#c4b5fd', e: '#ffffff', w: '#ffffff', k: '#1e1136', m: '#fde68a' },
  },
  octo_gambler: {
    grid: OCTO_CROWN,
    palette: { o: '#1c0b16', B: '#9d2b57', h: '#e0638f', e: '#fef08a', w: '#fef08a', k: '#1a0a14', m: '#fde047', Y: '#f5c351' },
  },
  octo_giant: {
    grid: OCTO_CTHULHU,
    palette: { o: '#1a0912', B: '#a82838', d: '#6e1623', W: '#d97706', y: '#fef08a', e: '#fef08a', k: '#1c0a0a' },
  },
  octo_mimic: {
    grid: OCTO_CLASSIC,
    palette: { o: '#141729', B: '#38bdf8', h: '#f472b6', e: '#fef08a', w: '#fef08a', k: '#0f172a', m: '#a7f3d0' },
  },
  octo_bluering: {
    grid: OCTO_PEARL,
    palette: { o: '#1c1506', B: '#eab308', h: '#38bdf8', e: '#06b6d4', w: '#38bdf8', k: '#0f172a', m: '#fef9c3', W: '#22d3ee' },
  },
  octo_doc: {
    grid: OCTO_VIKING,
    palette: { o: '#111827', B: '#4b5563', H: '#22c55e', W: '#94a3b8', y: '#86efac', k: '#0f172a', m: '#cbd5e1' },
  },
  octo_banker: {
    grid: OCTO_CROWN,
    palette: { o: '#121b14', B: '#2e7d5b', h: '#63c79b', e: '#fef08a', w: '#fef08a', k: '#0d1a14', m: '#fde047', Y: '#fbbf24' },
  },
  octo_metro: {
    grid: OCTO_LANTERN,
    palette: { o: '#0e1929', B: '#0ea5e9', h: '#7dd3fc', e: '#ffffff', w: '#ffffff', k: '#082f49', m: '#fde047', Y: '#f43f5e' },
  },
  octo_royal: {
    grid: OCTO_CROWN,
    palette: { o: '#170a24', B: '#7e22ce', h: '#c084fc', e: '#fef08a', w: '#fef08a', k: '#1f0b33', m: '#fcd34d', Y: '#facc15' },
  },
  octo_jelly: {
    grid: OCTO_JELLY,
    palette: { o: '#1b0d30', B: '#a855f7', h: '#f0abfc', d: '#6b21a8', e: '#ffffff' },
  },
  octo_alchemist: {
    grid: OCTO_LANTERN,
    palette: { o: '#0d1c1e', B: '#14b8a6', h: '#5eead4', e: '#fef08a', w: '#fef08a', k: '#042f2e', m: '#99f6e4', Y: '#a78bfa' },
  },

  // Ink Consumables
  ink_blue: {
    grid: INK_BOTTLE,
    palette: { o: '#0b1222', C: '#a87d52', G: '#94a3b8', w: '#e2e8f0', B: '#3b82f6', h: '#93c5fd', d: '#1d4ed8' },
  },
  ink_black: {
    grid: INK_BOTTLE,
    palette: { o: '#090b12', C: '#9e744c', G: '#94a3b8', w: '#e2e8f0', B: '#334155', h: '#64748b', d: '#0f172a' },
  },
  ink_red: {
    grid: INK_BOTTLE,
    palette: { o: '#1c0a0e', C: '#a87d52', G: '#94a3b8', w: '#fce7f3', B: '#e11d48', h: '#fda4af', d: '#9f1239' },
  },
  ink_green: {
    grid: INK_BOTTLE,
    palette: { o: '#081c10', C: '#a87d52', G: '#94a3b8', w: '#dcfce7', B: '#22c55e', h: '#86efac', d: '#15803d' },
  },
  ink_gold: {
    grid: INK_BOTTLE,
    palette: { o: '#1f1505', C: '#c28b3b', G: '#fde68a', w: '#fef9c3', B: '#eab308', h: '#fef08a', d: '#a16207' },
  },
  ink_holo: {
    grid: INK_BOTTLE,
    palette: { o: '#150b29', C: '#a78bfa', G: '#c4b5fd', w: '#f5d0fe', B: '#ec4899', h: '#38bdf8', d: '#7c3aed' },
  },
  ink_glass: {
    grid: INK_BOTTLE,
    palette: { o: '#0a1f2e', C: '#cbd5e1', G: '#e0f2fe', w: '#ffffff', B: '#67e8f9', h: '#ecfeff', d: '#0284c7' },
  },
  ink_ascend: {
    grid: INK_BOTTLE,
    palette: { o: '#1f1008', C: '#d97706', G: '#fed7aa', w: '#fff7ed', B: '#f97316', h: '#fde047', d: '#c2410c' },
  },

  // Star Core Consumables
  star_blue: {
    grid: STAR_CORE,
    palette: { o: '#0a1026', G: '#4f6aa8', B: '#3b82f6', h: '#93c5fd', W: '#e0f2fe', d: '#1d4ed8' },
  },
  star_cyan: {
    grid: STAR_CORE,
    palette: { o: '#071b26', G: '#38879c', B: '#06b6d4', h: '#67e8f9', W: '#ecfeff', d: '#0e7490' },
  },
  star_green: {
    grid: STAR_CORE,
    palette: { o: '#071c12', G: '#3c8a5e', B: '#22c55e', h: '#86efac', W: '#f0fdf4', d: '#15803d' },
  },
  star_amber: {
    grid: STAR_CORE,
    palette: { o: '#211406', G: '#a67632', B: '#f59e0b', h: '#fcd34d', W: '#fefce8', d: '#b45309' },
  },
  star_purple: {
    grid: STAR_CORE,
    palette: { o: '#160b29', G: '#7448a8', B: '#a855f7', h: '#d8b4fe', W: '#faf5ff', d: '#6b21a8' },
  },
  star_crimson: {
    grid: STAR_CORE,
    palette: { o: '#260812', G: '#9e3c53', B: '#f43f5e', h: '#fda4af', W: '#fff1f2', d: '#be123c' },
  },
  star_gold: {
    grid: STAR_CORE,
    palette: { o: '#241a05', G: '#b5912b', B: '#facc15', h: '#fef08a', W: '#ffffff', d: '#ca8a04' },
  },

  // Blinds
  blind_small: {
    grid: BLIND_SMALL,
    palette: { o: '#091f13', G: '#44b86a', h: '#84e8a4', d: '#236e3d' },
  },
  blind_big: {
    grid: BLIND_BIG,
    palette: { o: '#241109', B: '#a6532e', h: '#db8056', d: '#632c14' },
  },
  boss_eye: {
    grid: OCTO_CTHULHU,
    palette: { o: '#140924', B: '#7b4ca8', d: '#4f2c73', W: '#44306e', y: '#f5a642', e: '#f5a642', k: '#140821' },
  },
  boss_crimson: {
    grid: OCTO_CTHULHU,
    palette: { o: '#24070e', B: '#b82843', d: '#781427', W: '#701a2c', y: '#fde047', e: '#fde047', k: '#1c050a' },
  },
  boss_crystal: {
    grid: OCTO_CTHULHU,
    palette: { o: '#07172b', B: '#2563eb', d: '#1e3a8a', W: '#38bdf8', y: '#e0f2fe', e: '#e0f2fe', k: '#0f172a' },
  },
  boss_kelp: {
    grid: OCTO_CTHULHU,
    palette: { o: '#061c11', B: '#15803d', d: '#14532d', W: '#22c55e', y: '#fef08a', e: '#fef08a', k: '#052e16' },
  },
  boss_trench: {
    grid: OCTO_VIKING,
    palette: { o: '#080c17', B: '#334155', H: '#475569', W: '#cbd5e1', y: '#f87171', k: '#090d16', m: '#94a3b8' },
  },
  boss_bind: {
    grid: OCTO_CTHULHU,
    palette: { o: '#1f0d1b', B: '#a21caf', d: '#701a75', W: '#e879f9', y: '#fde047', e: '#fde047', k: '#1c0819' },
  },
  boss_shroud: {
    grid: OCTO_GHOST,
    palette: { o: '#090f1f', h: '#94a3b8', B: '#475569', d: '#1e293b', e: '#f87171', k: '#090d16' },
  },
  boss_rlyeh: {
    grid: OCTO_CROWN,
    palette: { o: '#081713', B: '#0f766e', h: '#2dd4bf', e: '#fbbf24', w: '#fbbf24', k: '#042f2e', m: '#5eead4', Y: '#f59e0b' },
  },

  // Ambient / UI Sprites
  coin: {
    grid: COIN_SPRITE,
    palette: { o: '#2b1b05', Y: '#f5c351', h: '#fff3b0', W: '#ffe07d', d: '#b57b1b' },
  },
  mini_ghost: {
    grid: MINI_GHOST_SPRITE,
    palette: { o: '#1d2d50', W: '#e8f1ff', B: '#94b8f2', k: '#111827' },
  },
  eyeball: {
    grid: EYEBALL_SPRITE,
    palette: { o: '#1f0f14', W: '#f4f6f8', R: '#cf4848', G: '#4cc964', g: '#8ef59e', k: '#0f172a' },
  },
  card_back_octo: {
    grid: CARD_BACK_OCTO,
    palette: { o: '#2c4a8a', B: '#84aef5', k: '#1a2f63' },
  },
};

const dataUrlCache = new Map<string, string>();
const canvasCache = new Map<string, HTMLCanvasElement>();

export function getSpriteCanvas(key: string, scale = 4): HTMLCanvasElement {
  const cacheKey = `${key}@${scale}`;
  const existing = canvasCache.get(cacheKey);
  if (existing) return existing;
  const spec = SPRITE_SPECS[key] ?? SPRITE_SPECS.octo_kanaloa;
  const canvas = renderMatrixToCanvas(spec.grid, spec.palette, scale);
  canvasCache.set(cacheKey, canvas);
  return canvas;
}

export function getSpriteDataUrl(key: string, scale = 4): string {
  const cacheKey = `${key}@${scale}`;
  const existing = dataUrlCache.get(cacheKey);
  if (existing) return existing;
  const canvas = getSpriteCanvas(key, scale);
  const url = canvas.toDataURL('image/png');
  dataUrlCache.set(cacheKey, url);
  return url;
}
