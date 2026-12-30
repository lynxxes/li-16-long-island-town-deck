/**
 * LI-16 Strict 1-Bit Animated Landmark Sprite Renderer (128×64 Native)
 *
 * Uses ONLY two colors pulled live from the active Screen Palette:
 *   --screen-fg (lit pixel) and --screen-bg (unlit pixel)
 * with fine 4×4 Bayer ordered dithering for sky gradients, surf spray, mist, and reflections.
 *
 * Two-Tier Architecture:
 *   - Tier 1: 12 bespoke iconic Long Island animated 1-bit sprites
 *   - Tier 2: Deterministic 3-layer modular compositor (Sky + Hero Silhouette + Foreground Motion)
 */

import { createTownRng } from '../audio/prng.js';

export const SPRITE_W = 128;
export const SPRITE_H = 64;

// Authentic 4×4 Bayer ordered dithering matrix (values 0..15)
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// Explicit Tier-1 Iconic Long Island Station → Sprite Type Map
export const TIER1_SPRITE_MAP = {
  // 1. Montauk Lighthouse
  montauk: 'montauk_lighthouse',
  'montauk-point-lighthouse': 'montauk_lighthouse',
  'horton-point-lighthouse': 'montauk_lighthouse',

  // 2. The Big Duck
  'the-big-duck-flanders': 'big_duck',
  flanders: 'big_duck',
  riverhead: 'big_duck',

  // 3. Jones Beach Water Tower
  'jones-beach-state-park': 'jones_beach_tower',
  wantagh: 'jones_beach_tower',
  'tobay-beach': 'jones_beach_tower',
  'long-beach-boardwalk': 'jones_beach_tower',

  // 4. Fire Island Lighthouse
  'fire-island-lighthouse': 'fire_island_lighthouse',
  'robert-moses-state-park': 'fire_island_lighthouse',
  kismet: 'fire_island_lighthouse',
  'ocean-beach': 'fire_island_lighthouse',

  // 5. Oheka Castle
  'oheka-castle': 'oheka_castle',
  'old-westbury-gardens': 'oheka_castle',
  'old-westbury': 'oheka_castle',
  'vanderbilt-museum-planetarium': 'oheka_castle',
  'sagamore-hill': 'oheka_castle',
  'sands-point': 'oheka_castle',

  // 6. LIRR Commuter Rail
  hicksville: 'lirr_commuter',
  ronkonkoma: 'lirr_commuter',
  mineola: 'lirr_commuter',
  'huntington-station': 'lirr_commuter',
  'port-jefferson-station': 'lirr_commuter',
  wyandanch: 'lirr_commuter',
  'central-islip': 'lirr_commuter',
  farmingdale: 'lirr_commuter',
  'valley-stream': 'lirr_commuter',
  hempstead: 'lirr_commuter',

  // 7. Greenport Vintage Carousel
  greenport: 'greenport_carousel',

  // 8. Kings Park Asylum / Sanctuary
  'kings-park-psychiatric-center': 'kings_park_asylum',
  'kings-park': 'kings_park_asylum',

  // 9. Babylon Village Duck Pond & Gazebo
  'babylon-village': 'babylon_pond',
  brightwaters: 'babylon_pond',
  roslyn: 'babylon_pond',
  malverne: 'babylon_pond',
  'stony-brook': 'babylon_pond',
  'bayard-cutting-arboretum': 'babylon_pond',

  // 10. Bay Shore / Harbor Ferry
  'bay-shore': 'bay_shore_ferry',
  sayville: 'bay_shore_ferry',
  'port-jefferson': 'bay_shore_ferry',
  freeport: 'bay_shore_ferry',
  'sag-harbor': 'bay_shore_ferry',
  'shelter-island': 'bay_shore_ferry',
  'oyster-bay': 'bay_shore_ferry',

  // 11. North Fork Vineyard Barn & Windmill
  mattituck: 'vineyard_barn',
  cutchogue: 'vineyard_barn',
  jamesport: 'vineyard_barn',
  peconic: 'vineyard_barn',
  'water-mill': 'vineyard_barn',
  'brightwaters-farms': 'vineyard_barn',
  'harbes-family-farm': 'vineyard_barn',
  'white-post-farms': 'vineyard_barn',
  'lewin-farms': 'vineyard_barn',
  'schmitts-family-farm': 'vineyard_barn',
  'waterdrinker-family-farm': 'vineyard_barn',
  'wickhams-fruit-farm': 'vineyard_barn',
  'sang-lee-farms': 'vineyard_barn',
  'briermere-farms': 'vineyard_barn',
  'hanks-pumpkintown': 'vineyard_barn',
  'wolffer-estate-vineyard': 'vineyard_barn',
  'bedell-cellars': 'vineyard_barn',
  'kontokosta-winery': 'vineyard_barn',
  'macari-vineyards': 'vineyard_barn',
  'pindar-vineyards': 'vineyard_barn',

  // 12. Main Street Theater Marquee
  huntington: 'main_street_marquee',
  patchogue: 'main_street_marquee',
  'rockville-centre': 'main_street_marquee',
  bellmore: 'main_street_marquee',
  'great-neck-plaza': 'main_street_marquee',
  lynbrook: 'main_street_marquee',

  // 13. Cozy Corner Café & Atelier (CRNR Store & Atelier)
  'biz-crnr-lindenhurst': 'corner_cafe',
};

export function resolveSpriteType(station) {
  if (!station) return 'modular';
  if (station.spriteType) return station.spriteType;
  return TIER1_SPRITE_MAP[station.id] || 'modular';
}

// =========================================================================
// 1-BIT PIXEL FRAMEBUFFER (128×64 STRICT BOOLEAN GRID)
// =========================================================================
class BitCanvas {
  constructor() {
    this.buf = new Uint8Array(SPRITE_W * SPRITE_H);
  }

  clear(bit = 0) {
    this.buf.fill(bit ? 1 : 0);
  }

  set(x, y, bit = 1) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= SPRITE_W || iy < 0 || iy >= SPRITE_H) return;
    this.buf[iy * SPRITE_W + ix] = bit ? 1 : 0;
  }

  ditherSet(x, y, density, bit = 1) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= SPRITE_W || iy < 0 || iy >= SPRITE_H) return;
    const threshold = (BAYER_4X4[iy & 3][ix & 3] + 0.5) / 16;
    if (density > threshold) {
      this.buf[iy * SPRITE_W + ix] = bit ? 1 : 0;
    }
  }

  rect(x, y, w, h, bit = 1) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        this.set(xx, yy, bit);
      }
    }
  }

  ditherRect(x, y, w, h, density, bit = 1) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        this.ditherSet(xx, yy, density, bit);
      }
    }
  }

  ditherGradV(x, y, w, h, topDensity, botDensity) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const hh = Math.max(1, Math.round(h));
    for (let dy = 0; dy < hh; dy++) {
      const d = topDensity + (botDensity - topDensity) * (dy / hh);
      for (let dx = 0; dx < Math.round(w); dx++) {
        this.ditherSet(x0 + dx, y0 + dy, d, 1);
      }
    }
  }

  line(x0, y0, x1, y1, bit = 1) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      this.set(ix0, iy0, bit);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  circle(cx, cy, r, bit = 1, fill = true) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (fill ? d2 <= r * r + 1 : Math.abs(d2 - r * r) <= r) {
          this.set(cx + dx, cy + dy, bit);
        }
      }
    }
  }

  triangle(x0, y0, x1, y1, x2, y2, bit = 1) {
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(SPRITE_W - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(SPRITE_H - 1, Math.ceil(Math.max(y0, y1, y2)));
    const edge = (ax, ay, bx, by, px, py) => (px - ax) * (by - ay) - (py - ay) * (bx - ax);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = edge(x1, y1, x2, y2, x, y);
        const w1 = edge(x2, y2, x0, y0, x, y);
        const w2 = edge(x0, y0, x1, y1, x, y);
        if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) {
          this.set(x, y, bit);
        }
      }
    }
  }

  // Fine 128×64 reusable pixel props
  cloud(x, y, frame) {
    const cx = ((Math.round(x) + frame * 4) % (SPRITE_W + 30)) - 15;
    this.rect(cx + 5, y, 10, 2, 1);
    this.rect(cx + 2, y + 2, 16, 2, 1);
    this.rect(cx, y + 4, 20, 2, 1);
    this.rect(cx + 4, y + 2, 11, 2, 0);
    this.ditherRect(cx + 2, y + 4, 16, 1, 0.35, 0);
  }

  gull(x, y, frame) {
    const gx = ((Math.round(x) + frame * 5) % (SPRITE_W + 18)) - 9;
    const flap = frame % 2 === 0;
    this.rect(gx, y, 2, 1, 1);
    if (flap) {
      this.line(gx - 3, y - 2, gx, y, 1);
      this.line(gx + 1, y, gx + 4, y - 2, 1);
    } else {
      this.line(gx - 3, y + 1, gx, y, 1);
      this.line(gx + 1, y, gx + 4, y + 1, 1);
    }
  }

  star(x, y, frame, phase = 0) {
    const on = (frame + phase) % 2 === 0;
    this.set(x, y, 1);
    if (on) {
      this.set(x - 1, y, 1);
      this.set(x + 1, y, 1);
      this.set(x, y - 1, 1);
      this.set(x, y + 1, 1);
    }
  }

  water(topY, frame, choppy = false) {
    this.ditherGradV(0, topY, SPRITE_W, SPRITE_H - topY, 0.18, 0.44);
    for (let y = topY + 2; y < SPRITE_H; y += 3) {
      const rowPhase = ((y - topY) / 3) | 0;
      const spacing = choppy ? 16 : 20;
      const shift = (frame * (choppy ? 4 : 2) + rowPhase * 7) % spacing;
      for (let x = -spacing; x < SPRITE_W + spacing; x += spacing) {
        const wx = x + shift;
        const len = choppy ? 6 : 9;
        this.rect(wx, y, len, 1, 1);
        if (choppy && rowPhase % 2 === 0) {
          this.rect(wx + 2, y - 1, 3, 1, 1);
        }
      }
    }
  }
}

// =========================================================================
// TIER 1 — 12 HIGH-DETAIL 128×64 BESPOKE ICONIC LONG ISLAND 1-BIT SPRITES
// =========================================================================

function drawMontaukLighthouse(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 26, 0.28, 0.03);
  b.star(14, 7, frame, 0);
  b.star(40, 11, frame, 1);
  b.star(66, 5, frame, 0);
  b.star(26, 17, frame, 1);

  // Rotating 4-frame Bayer-dithered Montauk Lighthouse beam!
  const beamConfigs = [
    { len: 74, spread: 10, dens: 0.62 },
    { len: 46, spread: 7, dens: 0.48 },
    { len: 18, spread: 4, dens: 0.34 },
    { len: 56, spread: 8, dens: 0.54 },
  ];
  const bm = beamConfigs[frame % 4];
  const lx = 96;
  const ly = 14;
  for (let x = lx - bm.len; x < lx; x++) {
    const p = (lx - x) / bm.len;
    const half = 1.5 + p * bm.spread;
    for (let y = Math.round(ly - half); y <= Math.round(ly + half); y++) {
      b.ditherSet(x, y, bm.dens * (1 - p * 0.42), 1);
    }
  }

  // Rolling Atlantic surf + crashing whitecap spray on headland rocks
  b.water(44, frame, true);
  const spray = frame % 2 === 0 ? 6 : 3;
  b.ditherRect(70, 44 - spray, 12, spray + 3, 0.72, 1);
  b.ditherRect(64, 46 - Math.floor(spray / 2), 9, 4, 0.52, 1);

  // Sculpted Montauk Point Bluff with stratified rock dither
  b.rect(78, 41, 50, 23, 1);
  b.triangle(72, 46, 82, 37, 92, 46, 1);
  b.rect(82, 37, 46, 6, 1);
  b.ditherRect(80, 43, 46, 19, 0.3, 0);
  b.line(82, 41, 124, 41, 0);

  // Iconic Striped Montauk Point Lighthouse (fine tapered stone tower)
  b.rect(94, 18, 9, 20, 1);
  b.rect(93, 30, 11, 8, 1); // Tapered base
  b.rect(95, 19, 7, 5, 0); // Upper white band
  b.rect(95, 29, 7, 7, 0); // Lower white band (middle dark stripe remains lit)
  b.rect(97, 32, 3, 4, 1); // Arched tower doorway
  // Gallery deck + lantern room + cupola cap
  b.rect(92, 16, 13, 2, 1);
  b.rect(95, 11, 7, 5, 1);
  b.rect(96, 12, 5, 3, frame % 2 === 0 ? 0 : 1); // Blinking Fresnel lens
  b.triangle(94, 11, 98, 6, 103, 11, 1);
  b.line(98, 4, 98, 6, 1);

  // Keeper's house & flagpole
  b.rect(107, 28, 16, 10, 1);
  b.triangle(105, 28, 115, 22, 125, 28, 1);
  b.rect(110, 31, 3, 3, 0);
  b.rect(117, 31, 3, 3, 0);
  b.line(88, 26, 88, 37, 1);
  b.rect(89, 26, frame % 2 === 0 ? 4 : 3, 2, 1);
}

function drawBigDuck(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.14, 0.02);
  b.cloud(10, 6, frame);
  b.cloud(86, 9, frame);

  // Route 24 roadside grass & wooden rail fence
  b.rect(0, 52, SPRITE_W, 12, 1);
  b.ditherRect(0, 53, SPRITE_W, 10, 0.34, 0);
  b.line(0, 48, 32, 48, 1);
  b.line(96, 48, SPRITE_W, 48, 1);
  for (let x = 6; x < SPRITE_W; x += 14) {
    if (x > 30 && x < 96) continue;
    b.rect(x, 45, 2, 7, 1);
  }

  // Iconic 20-foot Ferro-Concrete Pekin Duck!
  b.rect(36, 33, 50, 19, 1);
  b.rect(32, 37, 57, 14, 1);
  b.triangle(24, 30, 38, 32, 34, 44, 1); // Upturned tail
  // Wing contour subtle dither
  b.ditherRect(38, 38, 22, 9, 0.25, 0);
  // Sweeping neck & proud head
  b.rect(70, 18, 16, 19, 1);
  b.circle(82, 18, 9, 1, true);
  // Sculpted Pekin beak
  b.rect(90, 16, 14, 5, 1);
  b.rect(92, 21, 10, 2, 1);
  b.line(91, 19, 103, 19, 0);

  // Gently blinking red-taillight eye
  if (frame === 3) {
    b.rect(82, 16, 4, 1, 0);
  } else {
    b.rect(82, 15, 4, 4, 0);
    b.rect(83, 16, 2, 2, 1);
  }

  // Gift-shop door & paned windows built into the duck's flank
  b.rect(57, 40, 10, 12, 0);
  b.rect(60, 42, 4, 4, 1);
  b.rect(42, 39, 9, 7, 0);
  b.line(46, 39, 46, 46, 1);
  b.line(42, 42, 51, 42, 1);
  b.rect(72, 39, 8, 7, 0);
  b.line(76, 39, 76, 46, 1);
}

function drawJonesBeachTower(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 22, 0.16, 0.03);
  b.gull(20, 10, frame);
  b.gull(98, 13, frame + 1);
  b.cloud(6, 7, frame);

  // Monumental Art Deco Jones Beach Water Tower
  b.rect(57, 16, 14, 32, 1);
  b.rect(59, 10, 10, 6, 1);
  b.triangle(59, 10, 64, 3, 69, 10, 1); // Spire apex
  // Art Deco vertical fluted ribs & lantern arch
  b.rect(60, 18, 1, 27, 0);
  b.rect(67, 18, 1, 27, 0);
  b.rect(63, 12, 2, 4, 0);
  b.rect(62, 22, 4, 2, 0);
  b.rect(62, 30, 4, 2, 0);

  // Bathhouse colonnade wings
  b.rect(32, 39, 64, 9, 1);
  for (let x = 36; x <= 90; x += 7) {
    b.rect(x, 42, 4, 6, 0);
  }

  // Rolling Atlantic surf
  b.water(48, frame, true);

  // Foreground timber boardwalk railing
  b.rect(0, 56, SPRITE_W, 2, 1);
  b.rect(0, 61, SPRITE_W, 3, 1);
  for (let x = 6; x < SPRITE_W; x += 12) {
    b.rect(x, 55, 2, 9, 1);
  }
}

function drawFireIslandLighthouse(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 22, 0.2, 0.02);
  b.gull(22, 9, frame);
  b.cloud(82, 7, frame);

  // Tall Black-and-White Banded Fire Island Lighthouse
  b.rect(59, 12, 10, 38, 1);
  b.rect(57, 36, 14, 14, 1); // Tapered foundation
  // Signature crisp alternating white bands
  b.rect(60, 17, 8, 5, 0);
  b.rect(60, 28, 8, 6, 0);
  b.rect(59, 40, 10, 5, 0);
  // Gallery deck + rotating lantern beacon
  b.rect(56, 10, 16, 2, 1);
  b.rect(60, 6, 8, 4, 1);
  b.rect(61, 7, 6, 2, frame % 2 === 0 ? 0 : 1);
  b.triangle(59, 6, 64, 2, 69, 6, 1);

  if (frame % 2 === 0) {
    b.ditherRect(32, 6, 24, 4, 0.36, 1);
    b.ditherRect(72, 6, 24, 4, 0.36, 1);
  }

  // Sweeping sculpted Fire Island sand dunes
  for (let x = 0; x < SPRITE_W; x++) {
    const duneY = Math.round(49 + Math.sin(x * 0.06) * 4 + Math.cos(x * 0.025) * 2);
    b.rect(x, duneY, 1, SPRITE_H - duneY, 1);
    b.ditherRect(x, duneY + 2, 1, SPRITE_H - duneY, 0.32, 0);
  }

  // Swaying beach grass tufts synced to beat
  const sway = frame % 2 === 0 ? -2 : 2;
  [12, 26, 40, 86, 102, 116].forEach((gx) => {
    const gy = Math.round(49 + Math.sin(gx * 0.06) * 4);
    b.line(gx, gy, gx + sway, gy - 7, 1);
    b.line(gx + 3, gy, gx + 3 + sway, gy - 6, 1);
    b.line(gx - 3, gy, gx - 3 + sway, gy - 5, 1);
  });
}

function drawOhekaCastle(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 30, 0.32, 0.05);
  b.star(12, 7, frame, 0);
  b.star(30, 12, frame, 1);
  b.star(64, 5, frame, 1);
  b.star(98, 8, frame, 0);
  b.star(116, 14, frame, 1);

  // Grand French Chateau facade with steep mansard roof & turrets
  b.rect(24, 30, 80, 22, 1);
  // Left & Right peaked turrets
  b.rect(22, 20, 14, 32, 1);
  b.triangle(20, 20, 29, 8, 38, 20, 1);
  b.rect(92, 20, 14, 32, 1);
  b.triangle(90, 20, 99, 8, 108, 20, 1);
  // Central grand pavilion & finial
  b.rect(48, 18, 32, 34, 1);
  b.triangle(46, 18, 64, 8, 82, 18, 1);
  b.line(64, 4, 64, 8, 1);
  // Mansard roof dither texture
  b.ditherRect(50, 14, 28, 4, 0.35, 0);

  // Fine illuminated chateau windows
  for (let wx = 26; wx <= 98; wx += 7) {
    if (wx > 55 && wx < 72) continue;
    b.rect(wx, 34, 3, 5, 0);
    b.rect(wx, 42, 3, 5, 0);
  }
  b.rect(59, 23, 10, 5, frame % 2 === 0 ? 0 : 1);
  b.rect(59, 42, 10, 10, 0); // Grand entry arch

  // Formal reflecting pool & manicured hedges
  b.rect(0, 52, SPRITE_W, 12, 1);
  b.rect(34, 54, 60, 8, 0);
  b.ditherRect(36, 55, 56, 6, frame % 2 === 0 ? 0.32 : 0.48, 1);
  [8, 18, 108, 118].forEach((hx) => {
    b.circle(hx, 52, 4, 1, true);
    b.set(hx - 1, 51, 0);
  });
}

function drawLirrCommuter(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 24, 0.22, 0.03);
  b.star(16, 7, frame, 0);
  b.star(106, 6, frame, 1);
  b.star(62, 10, frame, 1);

  // Distant commuter town skyline
  const buildings = [
    [4, 28, 16], [24, 23, 18], [48, 27, 14], [68, 22, 22], [96, 26, 18],
  ];
  buildings.forEach(([rx, ry, rw]) => {
    b.ditherRect(rx, ry, rw, 45 - ry, 0.34, 1);
  });

  // Elevated LIRR steel truss viaduct
  b.rect(0, 45, SPRITE_W, 4, 1);
  b.ditherRect(0, 46, SPRITE_W, 2, 0.3, 0);
  for (let px = 10; px < SPRITE_W; px += 28) {
    b.rect(px, 49, 5, 15, 1);
  }

  // Blinking railroad crossing signal post
  b.rect(114, 26, 2, 19, 1);
  b.rect(109, 28, 12, 2, 1);
  if (frame % 2 === 0) {
    b.rect(109, 27, 3, 3, 1);
    b.set(110, 28, 0);
  } else {
    b.rect(118, 27, 3, 3, 1);
    b.set(119, 28, 0);
  }

  // Smoothly gliding 4-car LIRR M7/M9 Commuter Train!
  const trainX = ((frame * 16) % (SPRITE_W + 104)) - 96;
  for (let car = 0; car < 4; car++) {
    const cx = trainX + car * 25;
    b.rect(cx, 34, 23, 11, 1);
    b.rect(cx, 41, 23, 1, 0); // Commuter stripe
    for (let w = 2; w <= 18; w += 4) {
      b.rect(cx + w, 36, 3, 4, 0); // Lit passenger windows
    }
  }
  b.ditherRect(trainX + 98, 37, 14, 5, 0.48, 1); // Headlight cone
}

function drawGreenportCarousel(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.14, 0.02);
  b.cloud(14, 6, frame);
  b.gull(98, 9, frame);

  // Harbor water & weathered wooden pier
  b.water(49, frame, false);
  b.rect(0, 48, 96, 4, 1);
  for (let px = 10; px <= 90; px += 18) {
    b.rect(px, 52, 4, 12, 1);
  }
  // Right dock mooring piling
  b.rect(110, 41, 5, 23, 1);
  b.rect(110, 44, 5, 1, 0);
  b.rect(110, 46, 5, 1, 0);

  // Iconic Greenport Harbor Carousel Pavilion
  b.rect(22, 26, 56, 22, 1);
  b.rect(25, 28, 50, 19, 0); // Open carousel interior
  // Conical striped spinning canopy roof
  b.triangle(16, 26, 50, 9, 84, 26, 1);
  const shift = frame % 2 === 0 ? 0 : 5;
  for (let sx = 24 + shift; sx < 76; sx += 10) {
    b.line(50, 10, sx, 25, 0);
  }
  // Spinning pennant flag
  b.line(50, 4, 50, 9, 1);
  b.rect(51, 4, frame % 2 === 0 ? 7 : 4, 3, 1);

  // Bobbing carousel horses & brass poles
  for (let h = 0; h < 5; h++) {
    const hx = 29 + h * 10;
    const bob = (h + frame) % 2 === 0 ? 0 : -3;
    b.line(hx + 3, 28, hx + 3, 46, 1);
    b.rect(hx, 37 + bob, 6, 4, 1);
    b.rect(hx + 5, 34 + bob, 3, 3, 1);
    b.set(hx + 1, 41 + bob, 1);
    b.set(hx + 5, 41 + bob, 1);
  }
}

function drawKingsParkAsylum(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 32, 0.36, 0.07);
  b.circle(106, 11, 5, 1, true);
  b.circle(109, 10, 5, 0, true); // Crescent moon

  // Towering Brick Building 93 Monolith
  b.rect(36, 16, 56, 37, 1);
  b.rect(46, 10, 36, 7, 1);
  b.rect(56, 5, 16, 5, 1);
  // Subtle weathered brick dither along upper cornice
  b.ditherRect(38, 17, 52, 3, 0.25, 0);

  // Rows of hollow dark arched windows (eerie single flickering pane)
  for (let wy = 21; wy <= 42; wy += 6) {
    for (let wx = 40; wx <= 85; wx += 6) {
      const lit = (wx + wy) % 17 === 0 && frame % 4 === 2;
      b.rect(wx, wy, 3, 4, lit ? 1 : 0);
    }
  }
  b.rect(60, 44, 8, 9, 0); // Front portal arch

  // Swaying gnarled dead trees flanking grounds
  const sway = frame % 2 === 0 ? 0 : 2;
  b.rect(14, 32, 4, 22, 1);
  b.line(15, 36, 6 + sway, 26, 1);
  b.line(17, 34, 25 + sway, 24, 1);
  b.line(15, 40, 8 + sway, 34, 1);

  b.rect(109, 33, 4, 21, 1);
  b.line(110, 36, 101 + sway, 27, 1);
  b.line(112, 34, 120 + sway, 24, 1);

  // Drifting Bayer mist ribbons across grounds
  b.rect(0, 53, SPRITE_W, 11, 1);
  const mistX = (frame * 8) % 32;
  for (let mx = -32; mx < SPRITE_W + 32; mx += 32) {
    b.ditherRect(mx + mistX, 48, 22, 6, 0.56, 1);
    b.ditherRect(mx - mistX + 14, 54, 24, 5, 0.26, 0);
  }
}

function drawBabylonPond(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.14, 0.02);
  b.cloud(14, 6, frame);
  b.cloud(88, 9, frame);

  // Argyle Park weeping willow & shade oaks
  b.circle(18, 30, 10, 1, true);
  b.circle(30, 33, 8, 1, true);
  b.ditherRect(10, 28, 22, 12, 0.35, 0);
  b.rect(17, 39, 4, 8, 1);

  // Iconic Babylon Village Argyle Park Gazebo!
  b.triangle(72, 24, 94, 12, 116, 24, 1); // Steep octagonal roof
  b.ditherRect(78, 19, 32, 4, 0.25, 0);
  b.rect(74, 24, 40, 3, 1);
  b.line(94, 8, 94, 12, 1); // Spire finial
  // Gazebo posts, lattice & railing
  b.rect(77, 27, 3, 18, 1);
  b.rect(93, 27, 2, 18, 1);
  b.rect(108, 27, 3, 18, 1);
  b.rect(75, 38, 38, 2, 1);
  b.rect(72, 44, 44, 4, 1);

  // Pond bank & gentle animated duck pond ripples
  b.rect(0, 46, SPRITE_W, 2, 1);
  b.water(48, frame, false);

  // Swimming village duck gliding across Argyle Pond
  const dx = 22 + (frame % 4) * 7;
  const dy = 53 + (frame % 2);
  b.rect(dx, dy, 8, 4, 1);
  b.rect(dx + 5, dy - 4, 4, 4, 1);
  b.rect(dx + 9, dy - 3, 2, 1, 1); // Beak
  b.set(dx + 7, dy - 3, 0); // Eye
  b.line(dx - 8, dy + 4, dx - 1, dy + 4, 1);
}

function drawBayShoreFerry(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.16, 0.02);
  b.gull(20, 9, frame);
  b.gull(96, 12, frame + 1);

  // Great South Bay water
  b.water(44, frame, true);

  // Fire Island Ferry chugging smoothly across the bay!
  const fx = 32 + (frame % 2) * 2;
  const fy = 34 + (frame % 2 === 0 ? 0 : 1);
  // Sculpted steel hull
  b.rect(fx, fy + 8, 58, 8, 1);
  b.triangle(fx + 58, fy + 8, fx + 67, fy + 8, fx + 58, fy + 16, 1);
  b.rect(fx + 3, fy + 12, 54, 1, 0);
  // Lower & upper passenger decks + railings
  b.rect(fx + 8, fy, 44, 8, 1);
  for (let w = 12; w <= 46; w += 6) {
    b.rect(fx + w, fy + 2, 4, 4, 0);
  }
  b.rect(fx + 32, fy - 7, 15, 7, 1);
  b.rect(fx + 36, fy - 5, 8, 3, 0);
  // Smokestack
  b.rect(fx + 18, fy - 8, 5, 8, 1);

  // Rising dithered 1-bit pixel smoke puffs
  const pShift = frame * 4;
  b.circle(fx + 18 - (pShift % 14), fy - 13 - (frame % 2), 3, 1, true);
  b.ditherRect(fx + 7 - (pShift % 16), fy - 20, 9, 6, 0.55, 1);
  b.ditherRect(fx - 6 - (pShift % 18), fy - 24, 8, 5, 0.36, 1);

  // Trailing wake foam
  b.line(fx - 18, fy + 15, fx - 1, fy + 15, 1);
  b.line(fx - 12, fy + 18, fx + 4, fy + 18, 1);
}

function drawVineyardBarn(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.14, 0.02);
  b.cloud(14, 6, frame);

  // Rustic North Fork Barn with cupola
  b.rect(14, 28, 38, 21, 1);
  b.triangle(10, 28, 33, 15, 56, 28, 1);
  b.rect(30, 11, 6, 5, 1); // Cupola
  b.rect(32, 12, 2, 2, 0);
  // Cross-braced barn doors & hayloft
  b.rect(26, 36, 14, 13, 0);
  b.line(26, 36, 39, 48, 1);
  b.line(39, 36, 26, 48, 1);
  b.rect(30, 22, 6, 5, 0);

  // North Fork Windmill with slowly turning 4-frame sails
  const wx = 98;
  const wy = 21;
  b.line(wx - 6, 49, wx - 2, wy, 1);
  b.line(wx + 6, 49, wx + 2, wy, 1);
  b.line(wx - 5, 40, wx + 5, 40, 1);
  b.line(wx - 4, 31, wx + 4, 31, 1);
  const angle = (frame * Math.PI) / 4;
  for (let blade = 0; blade < 4; blade++) {
    const a = angle + (blade * Math.PI) / 2;
    const ex = wx + Math.cos(a) * 14;
    const ey = wy + Math.sin(a) * 14;
    b.line(wx, wy, ex, ey, 1);
    b.line(wx, wy, ex + Math.cos(a + 0.28) * 11, ey + Math.sin(a + 0.28) * 11, 1);
  }

  // Rolling Vineyard Trellis Rows foreground
  b.rect(0, 49, SPRITE_W, 15, 1);
  b.ditherRect(0, 50, SPRITE_W, 13, 0.26, 0);
  for (let row = 0; row < 2; row++) {
    const ry = 53 + row * 5;
    b.line(0, ry, SPRITE_W, ry, 0);
    for (let post = 6 + row * 6; post < SPRITE_W; post += 12) {
      b.rect(post, ry - 2, 2, 4, 1);
    }
  }
}

function drawMainStreetMarquee(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.26, 0.04);
  b.star(12, 7, frame, 0);
  b.star(114, 8, frame, 1);

  // Historic Main Street Art Deco Theater Facade
  b.rect(18, 15, 92, 40, 1);
  b.rect(26, 10, 76, 5, 1);
  for (let x = 28; x <= 98; x += 5) {
    b.rect(x, 12, 2, 2, 0);
  }
  // Vertical neon blade sign
  b.rect(60, 3, 8, 18, 1);
  b.rect(62, 6, 4, 3, frame % 2 === 0 ? 0 : 1);
  b.rect(62, 12, 4, 3, frame % 2 === 1 ? 0 : 1);

  // Projecting Glowing Theater Marquee
  b.rect(22, 22, 84, 18, 0);
  b.rect(24, 24, 80, 14, 1);
  b.rect(27, 27, 74, 8, 0);

  // Chasing 1-bit marquee bulbs around perimeter!
  for (let x = 24; x <= 103; x += 3) {
    const on = ((Math.floor(x / 3) + frame) & 1) === 0;
    b.set(x, 24, on ? 0 : 1);
    b.set(x, 37, on ? 1 : 0);
  }
  for (let y = 25; y <= 36; y += 3) {
    const on = ((Math.floor(y / 3) + frame) & 1) === 0;
    b.set(24, y, on ? 0 : 1);
    b.set(103, y, on ? 1 : 0);
  }

  // Crisp marquee title letter blocks
  for (let x = 33; x <= 91; x += 7) {
    b.rect(x, 29, 5, 4, 1);
    b.rect(x + 1, 30, 2, 2, 0);
  }

  // Box office & Main Street sidewalk
  b.rect(57, 43, 14, 12, 0);
  b.rect(60, 45, 8, 5, 1);
  b.rect(31, 44, 12, 11, 0);
  b.rect(85, 44, 12, 11, 0);
  b.rect(0, 55, SPRITE_W, 9, 1);
  b.ditherRect(0, 56, SPRITE_W, 7, 0.3, 0);
}

function drawCornerCafe(b, frame) {
  // Subtle morning/twilight dithered sky + drifting cloud + twinkling star
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.16, 0.02);
  b.cloud(8, 5, frame);
  b.star(114, 7, frame, 0);
  b.star(102, 12, frame, 2);

  // Cozy Corner Brick Storefront Building (2-story parapet silhouette)
  b.rect(18, 13, 86, 43, 1);
  b.rect(15, 10, 92, 4, 1); // Roof cornice trim
  b.rect(18, 12, 86, 1, 0); // Cornice shadow groove

  // Crisp pixel storefront signboard ("CRNR" centered 5px-tall pixel lettering)
  b.rect(37, 14, 48, 8, 0);
  // C (x=48..51, y=16..20)
  b.rect(49, 16, 3, 1, 1); b.rect(48, 17, 1, 3, 1); b.rect(49, 20, 3, 1, 1);
  // R (x=55..58, y=16..20) — classic pixel R with stepped leg
  b.rect(55, 16, 1, 5, 1); b.rect(56, 16, 2, 1, 1); b.set(58, 17, 1);
  b.rect(56, 18, 2, 1, 1); b.set(57, 19, 1); b.set(58, 20, 1);
  // N (x=62..66, y=16..20)
  b.rect(62, 16, 1, 5, 1); b.set(63, 17, 1); b.set(64, 18, 1); b.set(65, 19, 1); b.rect(66, 16, 1, 5, 1);
  // R (x=70..73, y=16..20)
  b.rect(70, 16, 1, 5, 1); b.rect(71, 16, 2, 1, 1); b.set(73, 17, 1);
  b.rect(71, 18, 2, 1, 1); b.set(72, 19, 1); b.set(73, 20, 1);

  // Striped Projecting Café Awning with scalloped fringe
  b.rect(14, 23, 94, 8, 1);
  for (let x = 16; x < 106; x += 8) {
    b.rect(x, 24, 4, 6, 0); // Classic café awning stripes
  }
  // Scalloped bottom valence
  for (let x = 15; x < 107; x += 4) {
    b.rect(x, 31, 3, 2, 1);
    b.set(x + 3, 31, 0);
  }

  // Left Cozy Corner Entrance Door (glass transom + warm lit pane + handle)
  b.rect(23, 35, 18, 21, 0);
  b.rect(25, 37, 14, 10, 1); // Warm glowing glass upper pane
  b.ditherRect(26, 38, 12, 8, 0.25, 0);
  b.rect(26, 49, 12, 5, 1); // Lower wooden door panel
  b.rect(28, 50, 8, 3, 0);
  b.rect(37, 47, 2, 2, 1); // Brass door handle

  // Right Large Corner Atelier Display Window (dark interior framing glowing coffee cup)
  b.rect(46, 35, 52, 18, 0);
  b.rect(47, 36, 50, 16, 0);
  // Subtle warm interior shelf / magazine rack on right side of window
  b.rect(81, 45, 13, 6, 1);
  b.rect(83, 46, 3, 4, 0); // Print magazine #1
  b.rect(88, 46, 4, 4, 0); // Print magazine #2
  b.line(83, 47, 85, 47, 1);
  b.line(89, 48, 91, 48, 1);

  // Hero Steaming Coffee Cup Centered in the Display Window!
  const cx = 64;
  const cy = 44;
  // Saucer
  b.rect(cx - 8, cy + 7, 16, 2, 1);
  b.rect(cx - 6, cy + 9, 12, 1, 1);
  // Cup body & handle
  b.rect(cx - 6, cy + 1, 12, 6, 1);
  b.rect(cx - 5, cy + 6, 10, 1, 1);
  b.rect(cx + 6, cy + 2, 3, 4, 1);
  b.rect(cx + 6, cy + 3, 2, 2, 0); // Handle cutout
  // Subtle glossy highlight on cup
  b.rect(cx - 4, cy + 2, 1, 3, 0);

  // Tempo-Synced 4-Frame Rising 1-Bit Coffee Steam Curls!
  const sPhase = frame % 4;
  const steamX1 = cx - 3 + (sPhase === 1 ? 1 : sPhase === 3 ? -1 : 0);
  const steamX2 = cx + 1 + (sPhase === 2 ? 1 : sPhase === 0 ? -1 : 0);
  const steamX3 = cx + 4 + (sPhase === 1 ? -1 : 0);
  // Curl 1
  b.set(steamX1, cy - 1, 1);
  b.set(steamX1 + (sPhase % 2 === 0 ? 1 : -1), cy - 3, 1);
  b.set(steamX1, cy - 5, 1);
  if (sPhase % 2 === 0) b.set(steamX1 + 1, cy - 7, 1);
  // Curl 2 (taller center plume)
  b.set(steamX2, cy - 2, 1);
  b.set(steamX2 - (sPhase % 2 === 0 ? 1 : -1), cy - 4, 1);
  b.set(steamX2, cy - 6, 1);
  b.set(steamX2 + (sPhase % 2 === 0 ? 1 : 0), cy - 8, 1);
  // Curl 3
  b.set(steamX3, cy - 1, 1);
  b.set(steamX3 - 1, cy - 3, 1);
  if (sPhase >= 2) b.set(steamX3, cy - 5, 1);

  // Cute sidewalk A-frame café chalkboard sign outside right corner
  b.rect(107, 45, 9, 10, 1);
  b.rect(109, 47, 5, 5, 0);
  b.line(110, 49, 113, 49, 1);
  b.line(110, 51, 112, 51, 1);
  b.set(106, 55, 1);
  b.set(116, 55, 1);

  // Lindenhurst Corner Sidewalk Foreground
  b.rect(0, 56, SPRITE_W, 8, 1);
  b.ditherRect(0, 57, SPRITE_W, 6, 0.28, 0);
  // Crisp sidewalk curb blocks
  for (let x = 12; x < SPRITE_W; x += 22) {
    b.line(x, 56, x - 3, 63, 0);
  }
}

// =========================================================================
// TIER 2 — DETERMINISTIC 3-LAYER 128×64 MODULAR COMPOSITOR (250+ TOWNS)
// =========================================================================

function drawModularScene(b, station, frame) {
  const rng = createTownRng(`${station.id}:sprite`, station.seed || 1);
  const biome = station.biome || 'south_shore_bay';

  // --- LAYER 1: ANIMATED SKY (drifting clouds, twinkling stars, or 2-frame gulls) ---
  const skyStyle =
    biome === 'landmark_sanctuary' || biome === 'mid_island_hub'
      ? rng.pick(['stars', 'clouds'])
      : biome === 'beach_overworld' || biome === 'barrier_beach' || biome === 'east_end_montauk'
      ? rng.pick(['gulls', 'clouds'])
      : rng.pick(['clouds', 'gulls', 'stars']);

  if (skyStyle === 'stars') {
    b.ditherGradV(0, 0, SPRITE_W, 28, 0.3, 0.04);
    for (let i = 0; i < 8; i++) {
      b.star(rng.int(8, 120), rng.int(4, 20), frame, i);
    }
  } else {
    b.ditherGradV(0, 0, SPRITE_W, 20, 0.14, 0.02);
    if (skyStyle === 'clouds') {
      b.cloud(rng.int(6, 46), rng.int(5, 11), frame);
      b.cloud(rng.int(66, 108), rng.int(7, 15), frame);
    } else {
      b.gull(rng.int(12, 48), rng.int(7, 16), frame);
      b.gull(rng.int(68, 110), rng.int(6, 17), frame + 1);
    }
  }

  // --- LAYER 2: BIOME-APPROPRIATE HERO SILHOUETTE ---
  const biomeProps = {
    south_shore_bay: ['dock_sailboat', 'colonial_steeple', 'suburban_diner'],
    north_shore_gold_coast: ['coastal_bluff', 'colonial_steeple', 'dock_sailboat'],
    east_end_montauk: ['surf_waves', 'coastal_bluff', 'dock_sailboat'],
    north_fork_pastoral: ['pine_forest', 'colonial_steeple'],
    mid_island_hub: ['suburban_diner', 'colonial_steeple', 'pine_forest'],
    barrier_beach: ['surf_waves', 'dock_sailboat'],
    beach_overworld: ['surf_waves', 'coastal_bluff'],
    farm_harvest: ['pine_forest', 'colonial_steeple'],
    landmark_sanctuary: ['coastal_bluff', 'pine_forest', 'colonial_steeple'],
  };
  const heroProp = rng.pick(biomeProps[biome] || ['dock_sailboat', 'suburban_diner']);
  const flip = rng.chance(0.5);

  if (heroProp === 'dock_sailboat') {
    const dockX = flip ? 78 : 0;
    b.rect(dockX, 42, 50, 4, 1);
    for (let p = dockX + 6; p < dockX + 46; p += 13) {
      b.rect(p, 46, 4, 18, 1);
    }
    const bx = flip ? 26 : 72;
    const bob = frame % 2 === 0 ? 0 : -2;
    b.rect(bx, 40 + bob, 22, 5, 1);
    b.rect(bx + 3, 45 + bob, 16, 1, 1);
    b.line(bx + 10, 22 + bob, bx + 10, 40 + bob, 1);
    b.triangle(bx + 11, 23 + bob, bx + 11, 38 + bob, bx + 23, 38 + bob, 1);
    b.triangle(bx + 9, 26 + bob, bx + 9, 38 + bob, bx + 2, 38 + bob, 1);
  } else if (heroProp === 'suburban_diner') {
    b.rect(24, 30, 80, 20, 1);
    b.rect(21, 28, 86, 3, 1); // Chrome roof trim
    b.rect(25, 29, 78, 1, 0);
    for (let wx = 29; wx <= 89; wx += 14) {
      b.rect(wx, 34, 10, 8, 0);
      b.line(wx + 5, 34, wx + 5, 42, 1);
    }
    // Roof neon DINER pylon
    b.rect(48, 18, 32, 9, 1);
    b.rect(50, 20, 28, 5, frame % 2 === 0 ? 0 : 1);
    b.rect(53, 22, 22, 1, frame % 2 === 0 ? 1 : 0);
  } else if (heroProp === 'colonial_steeple') {
    b.rect(40, 33, 48, 18, 1);
    b.triangle(36, 33, 64, 22, 92, 33, 1);
    b.rect(58, 15, 12, 13, 1);
    b.triangle(59, 15, 64, 4, 69, 15, 1); // Tall white steeple spire
    b.rect(61, 19, 6, 5, 0); // Belfry
    for (let wx = 45; wx <= 77; wx += 10) {
      b.rect(wx, 37, 5, 8, 0);
    }
    b.circle(20, 38, 9, 1, true);
    b.ditherRect(14, 34, 12, 8, 0.3, 0);
    b.rect(18, 45, 4, 7, 1);
    b.circle(108, 38, 9, 1, true);
    b.ditherRect(102, 34, 12, 8, 0.3, 0);
    b.rect(106, 45, 4, 7, 1);
  } else if (heroProp === 'surf_waves') {
    const sx = flip ? 92 : 18;
    b.circle(sx, 18, 8, 1, true);
    b.rect(sx - 8, 21, 17, 1, 0);
    b.rect(sx - 8, 24, 17, 2, 0);
    for (let x = 0; x < SPRITE_W; x++) {
      const waveY = Math.round(37 + Math.sin(x * 0.11 + frame * 1.1) * 4);
      b.rect(x, waveY, 1, 4, 1);
    }
  } else if (heroProp === 'pine_forest') {
    for (let i = 0; i < 11; i++) {
      const tx = 7 + i * 12;
      const th = 16 + ((i * 7 + (station.seed || 1)) % 13);
      b.triangle(tx - 8, 50, tx, 50 - th, tx + 8, 50, 1);
      b.triangle(tx - 6, 43, tx, 43 - Math.round(th * 0.7), tx + 6, 43, 1);
      b.rect(tx - 1, 49, 3, 4, 1);
    }
  } else {
    // North Shore Coastal Bluff + estate roof silhouette
    for (let x = 0; x < SPRITE_W; x++) {
      const h = Math.round(36 + Math.sin(x * 0.055) * 5);
      b.rect(x, h, 1, 48 - h, 1);
      b.ditherRect(x, h + 3, 1, 48 - h, 0.28, 0);
    }
    b.rect(48, 24, 32, 12, 1);
    b.triangle(45, 24, 64, 15, 83, 24, 1);
    for (let wx = 52; wx <= 74; wx += 6) {
      b.rect(wx, 28, 3, 4, 0);
    }
  }

  // --- LAYER 3: FOREGROUND MOTION (water scanlines, swaying grass, or flickering streetlamps) ---
  const fgStyle =
    heroProp === 'dock_sailboat' || heroProp === 'surf_waves' || heroProp === 'coastal_bluff'
      ? 'water'
      : heroProp === 'suburban_diner'
      ? 'lamps'
      : 'grass';

  if (fgStyle === 'water') {
    b.water(47, frame, heroProp === 'surf_waves');
  } else if (fgStyle === 'lamps') {
    b.rect(0, 50, SPRITE_W, 14, 1);
    b.ditherRect(0, 51, SPRITE_W, 12, 0.26, 0);
    [12, 114].forEach((lx) => {
      b.rect(lx, 31, 2, 20, 1);
      b.rect(lx - 3, 30, 8, 2, 1);
      if (frame % 2 === 0) {
        b.ditherRect(lx - 7, 32, 16, 8, 0.36, 1);
      }
    });
  } else {
    b.rect(0, 51, SPRITE_W, 13, 1);
    b.ditherRect(0, 52, SPRITE_W, 11, 0.34, 0);
    const sway = frame % 2 === 0 ? -2 : 2;
    for (let gx = 5; gx < SPRITE_W; gx += 10) {
      b.line(gx, 51, gx + sway, 45, 1);
      b.line(gx + 4, 51, gx + 4 + sway, 46, 1);
    }
  }
}

// =========================================================================
// MAIN 1-BIT SPRITE VIEWPORT RENDERER CLASS
// =========================================================================

export class LandmarkSpriteRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = SPRITE_W;
    this.canvas.height = SPRITE_H;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.bits = new BitCanvas();
    this.station = null;
    this.spriteType = 'babylon_pond';
    this.fgColor = '#8ee6cf';
    this.bgColor = '#10242e';

    this.frame = 0;
    this.bpm = 96;
    this.idleAccum = 0;
    this.dirty = true;
  }

  setStation(station, bpm) {
    this.station = station;
    this.spriteType = resolveSpriteType(station);
    if (bpm) this.bpm = bpm;
    this.frame = 0;
    this.idleAccum = 0;
    this.dirty = true;
    this.drawNow();
  }

  setBpm(bpm) {
    if (bpm && bpm > 40) this.bpm = bpm;
  }

  syncPaletteFromCss() {
    const styles = getComputedStyle(document.documentElement);
    const fg = styles.getPropertyValue('--screen-fg').trim();
    const bg = styles.getPropertyValue('--screen-bg').trim();
    if (fg) this.fgColor = fg;
    if (bg) this.bgColor = bg;
    this.dirty = true;
    this.drawNow();
  }

  onBeat(beatInBar) {
    if (beatInBar % 2 === 0) {
      this.frame = (this.frame + 1) % 4;
      this.dirty = true;
      this.drawNow();
    }
  }

  tick(dtSec, isPlaying) {
    if (!isPlaying) {
      const halfNoteSec = (60 / Math.max(60, this.bpm)) * 2;
      this.idleAccum += dtSec;
      if (this.idleAccum >= halfNoteSec) {
        this.idleAccum %= halfNoteSec;
        this.frame = (this.frame + 1) % 4;
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.drawNow();
    }
  }

  drawNow() {
    this.dirty = false;
    const b = this.bits;
    b.clear(0);

    switch (this.spriteType) {
      case 'montauk_lighthouse':
        drawMontaukLighthouse(b, this.frame);
        break;
      case 'big_duck':
        drawBigDuck(b, this.frame);
        break;
      case 'jones_beach_tower':
        drawJonesBeachTower(b, this.frame);
        break;
      case 'fire_island_lighthouse':
        drawFireIslandLighthouse(b, this.frame);
        break;
      case 'oheka_castle':
        drawOhekaCastle(b, this.frame);
        break;
      case 'lirr_commuter':
        drawLirrCommuter(b, this.frame);
        break;
      case 'greenport_carousel':
        drawGreenportCarousel(b, this.frame);
        break;
      case 'kings_park_asylum':
        drawKingsParkAsylum(b, this.frame);
        break;
      case 'babylon_pond':
        drawBabylonPond(b, this.frame);
        break;
      case 'bay_shore_ferry':
        drawBayShoreFerry(b, this.frame);
        break;
      case 'vineyard_barn':
        drawVineyardBarn(b, this.frame);
        break;
      case 'main_street_marquee':
        drawMainStreetMarquee(b, this.frame);
        break;
      case 'corner_cafe':
        drawCornerCafe(b, this.frame);
        break;
      default:
        drawModularScene(b, this.station || { id: 'default', biome: 'south_shore_bay', seed: 1 }, this.frame);
    }

    // Flush strict 2-color 1-bit buffer directly onto 128×64 canvas
    const ctx = this.ctx;
    ctx.fillStyle = this.bgColor;
    ctx.fillRect(0, 0, SPRITE_W, SPRITE_H);

    ctx.fillStyle = this.fgColor;
    const data = b.buf;
    for (let y = 0; y < SPRITE_H; y++) {
      const rowOffset = y * SPRITE_W;
      let runStart = -1;
      for (let x = 0; x <= SPRITE_W; x++) {
        const bit = x < SPRITE_W ? data[rowOffset + x] : 0;
        if (bit && runStart === -1) {
          runStart = x;
        } else if (!bit && runStart !== -1) {
          ctx.fillRect(runStart, y, x - runStart, 1);
          runStart = -1;
        }
      }
    }
  }
}
