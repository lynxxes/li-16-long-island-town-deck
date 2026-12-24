/**
 * LI-16 Strict 1-Bit Animated Landmark Sprite Renderer (96×48 Native)
 *
 * Uses ONLY two colors pulled live from the active Screen Palette:
 *   --screen-fg (lit pixel) and --screen-bg (unlit pixel)
 * with authentic 4×4 Bayer ordered dithering for gradients, water, sky, and mist.
 *
 * Two-Tier Architecture:
 *   - Tier 1: 12 bespoke iconic Long Island animated 1-bit sprites
 *   - Tier 2: Deterministic 3-layer modular compositor (Sky + Hero Silhouette + Foreground Motion)
 */

import { createTownRng } from '../audio/prng.js';

export const SPRITE_W = 96;
export const SPRITE_H = 48;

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
};

export function resolveSpriteType(station) {
  if (!station) return 'modular';
  if (station.spriteType) return station.spriteType;
  return TIER1_SPRITE_MAP[station.id] || 'modular';
}

// =========================================================================
// 1-BIT PIXEL FRAMEBUFFER (96×48 STRICT BOOLEAN GRID)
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

  ditherSet(x, y, density) {
    // density: 0..1 probability mapped deterministically via 4x4 Bayer threshold
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= SPRITE_W || iy < 0 || iy >= SPRITE_H) return;
    const threshold = (BAYER_4X4[iy & 3][ix & 3] + 0.5) / 16;
    if (density > threshold) {
      this.buf[iy * SPRITE_W + ix] = 1;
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

  ditherRect(x, y, w, h, density) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        this.ditherSet(xx, yy, density);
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
        this.ditherSet(x0 + dx, y0 + dy, d);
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

  // Reusable small pixel props
  cloud(x, y, frame) {
    const cx = ((Math.round(x) + frame * 3) % (SPRITE_W + 24)) - 12;
    this.rect(cx + 3, y, 8, 2, 1);
    this.rect(cx + 1, y + 2, 12, 2, 1);
    this.rect(cx, y + 3, 14, 1, 1);
    // Hollow inner sky highlight for airy 1-bit pocket look
    this.rect(cx + 3, y + 2, 7, 1, 0);
  }

  gull(x, y, frame) {
    const gx = ((Math.round(x) + frame * 4) % (SPRITE_W + 14)) - 7;
    const flap = frame % 2 === 0;
    this.set(gx, y, 1);
    if (flap) {
      this.set(gx - 2, y - 1, 1);
      this.set(gx - 1, y - 1, 1);
      this.set(gx + 1, y - 1, 1);
      this.set(gx + 2, y - 1, 1);
    } else {
      this.set(gx - 2, y + 1, 1);
      this.set(gx - 1, y, 1);
      this.set(gx + 1, y, 1);
      this.set(gx + 2, y + 1, 1);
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
    this.ditherGradV(0, topY, SPRITE_W, SPRITE_H - topY, 0.22, 0.45);
    for (let y = topY + 1; y < SPRITE_H; y += 3) {
      const shift = (frame * (choppy ? 4 : 2) + (y % 6 === 0 ? 5 : 0)) % 14;
      for (let x = -14; x < SPRITE_W + 14; x += 14) {
        const wx = x + shift;
        this.rect(wx, y, choppy ? 5 : 7, 1, 1);
        if (choppy) {
          this.set(wx + 2, y - 1, 1);
        }
      }
    }
  }
}

// =========================================================================
// TIER 1 — 12 BESPOKE ICONIC LONG ISLAND 1-BIT SPRITES
// =========================================================================

function drawMontaukLighthouse(b, frame) {
  // Subtle Bayer night/coastal sky gradient
  b.ditherGradV(0, 0, SPRITE_W, 20, 0.25, 0.04);
  b.star(12, 5, frame, 0);
  b.star(34, 8, frame, 1);
  b.star(54, 4, frame, 0);

  // Rotating 4-frame sweeping light beam!
  const beamConfigs = [
    { len: 52, yTop: 4, yBot: 17, dens: 0.55 },
    { len: 30, yTop: 7, yBot: 15, dens: 0.42 },
    { len: 12, yTop: 9, yBot: 13, dens: 0.3 },
    { len: 36, yTop: 6, yBot: 16, dens: 0.48 },
  ];
  const bm = beamConfigs[frame % 4];
  const lx = 73;
  const ly = 11;
  for (let x = lx - bm.len; x < lx; x++) {
    const progress = (lx - x) / bm.len;
    const half = 1 + progress * ((bm.yBot - bm.yTop) * 0.5);
    for (let y = Math.round(ly - half); y <= Math.round(ly + half); y++) {
      b.ditherSet(x, y, bm.dens * (1 - progress * 0.45));
    }
  }

  // Crashing Atlantic waves
  b.water(34, frame, true);
  // Whitecap surf spray hitting cliff base
  const sprayH = frame % 2 === 0 ? 4 : 2;
  b.ditherRect(55, 34 - sprayH, 8, sprayH + 2, 0.72);

  // Montauk headland cliff
  b.rect(60, 32, 36, 16, 1);
  b.triangle(56, 36, 63, 29, 70, 36, 1);
  b.rect(63, 29, 33, 4, 1);
  b.ditherRect(62, 33, 32, 13, 0.25); // Cliff contour texture

  // Striped Montauk Point Lighthouse
  b.rect(72, 14, 7, 15, 1);
  b.rect(73, 15, 5, 4, 0); // Upper white band
  b.rect(73, 22, 5, 6, 0); // Lower white band (middle dark stripe remains lit!)
  b.rect(73, 10, 5, 4, 1); // Lantern room
  b.rect(74, 11, 3, 2, frame % 2 === 0 ? 0 : 1); // Blinking lamp core
  b.triangle(72, 10, 75, 6, 79, 10, 1); // Cone cap
  // Keeper's house
  b.rect(81, 22, 11, 7, 1);
  b.triangle(80, 22, 86, 18, 92, 22, 1);
  b.rect(84, 24, 2, 2, 0);
  b.rect(88, 24, 2, 2, 0);
}

function drawBigDuck(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 14, 0.14, 0.02);
  b.cloud(10, 5, frame);
  b.cloud(68, 7, frame);

  // Roadside grassy ground & Route 24 fence
  b.rect(0, 40, SPRITE_W, 8, 1);
  b.ditherRect(0, 41, SPRITE_W, 6, 0.35);
  for (let x = 4; x < SPRITE_W; x += 12) {
    if (x > 24 && x < 72) continue;
    b.rect(x, 36, 2, 4, 1);
  }
  b.line(0, 38, 25, 38, 1);
  b.line(71, 38, SPRITE_W, 38, 1);

  // Iconic 20-foot Pekin Duck building silhouette!
  // Plump body
  b.rect(28, 25, 36, 15, 1);
  b.rect(24, 28, 42, 11, 1);
  b.rect(20, 24, 9, 8, 1); // Upturned tail feathers
  b.triangle(18, 24, 26, 24, 24, 30, 1);
  // Neck & proud head
  b.rect(52, 14, 12, 14, 1);
  b.circle(61, 14, 7, 1, true);
  // Iconic beak!
  b.rect(67, 13, 10, 4, 1);
  b.rect(68, 17, 8, 1, 1);
  b.line(68, 15, 76, 15, 0);

  // Gently blinking iconic red-taillight eye!
  const blink = frame === 3;
  if (blink) {
    b.rect(61, 13, 3, 1, 0);
  } else {
    b.rect(61, 12, 3, 3, 0);
    b.set(62, 13, 1);
  }

  // Shop front door & arched window carved into duck side
  b.rect(42, 31, 7, 9, 0);
  b.rect(44, 33, 3, 3, 1);
  b.rect(32, 30, 6, 5, 0);
  b.line(35, 30, 35, 35, 1);
  b.rect(53, 30, 5, 5, 0);
}

function drawJonesBeachTower(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.16, 0.03);
  b.gull(16, 8, frame);
  b.gull(74, 11, frame + 1);

  // Iconic tall Art Deco Jones Beach Water Tower rising dead center!
  b.rect(43, 11, 10, 25, 1);
  b.rect(45, 7, 6, 4, 1);
  b.triangle(45, 7, 48, 2, 51, 7, 1); // Spire pinnacle
  // Art Deco vertical fluted ribs & lantern windows
  b.rect(45, 13, 1, 21, 0);
  b.rect(50, 13, 1, 21, 0);
  b.rect(47, 9, 2, 3, 0);
  // Base pavilion colonnade
  b.rect(26, 30, 44, 6, 1);
  for (let x = 29; x <= 65; x += 6) {
    b.rect(x, 32, 3, 4, 0);
  }

  // Animated Atlantic Ocean surf rolling behind boardwalk
  b.water(36, frame, true);

  // Boardwalk railing foreground
  b.rect(0, 42, SPRITE_W, 2, 1);
  b.rect(0, 46, SPRITE_W, 2, 1);
  for (let x = 4; x < SPRITE_W; x += 10) {
    b.rect(x, 41, 2, 7, 1);
  }
}

function drawFireIslandLighthouse(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 16, 0.2, 0.02);
  b.gull(18, 7, frame);
  b.cloud(62, 6, frame);

  // Tall Black-and-White Banded Fire Island Lighthouse!
  b.rect(44, 9, 8, 28, 1);
  b.rect(43, 27, 10, 10, 1); // Wider tapered base
  // Signature crisp alternating black/white bands
  b.rect(45, 13, 6, 4, 0);
  b.rect(45, 22, 6, 4, 0);
  b.rect(44, 30, 8, 4, 0);
  // Gallery deck + rotating lantern beacon
  b.rect(42, 8, 12, 2, 1);
  b.rect(45, 5, 6, 3, 1);
  b.rect(46, 6, 4, 2, frame % 2 === 0 ? 0 : 1);
  b.triangle(44, 5, 48, 2, 52, 5, 1);

  // Subtle horizontal pulse rays on alternating beats
  if (frame % 2 === 0) {
    b.ditherRect(24, 5, 18, 3, 0.35);
    b.ditherRect(54, 5, 18, 3, 0.35);
  }

  // Sweeping barrier-island sand dunes
  for (let x = 0; x < SPRITE_W; x++) {
    const duneY = Math.round(37 + Math.sin(x * 0.075) * 3 + Math.cos(x * 0.03) * 2);
    b.rect(x, duneY, 1, SPRITE_H - duneY, 1);
    b.ditherRect(x, duneY + 2, 1, SPRITE_H - duneY, 0.35);
  }

  // Swaying beach grass tufts synced to beat
  const sway = frame % 2 === 0 ? -1 : 1;
  [10, 22, 32, 64, 76, 86].forEach((gx) => {
    const gy = Math.round(37 + Math.sin(gx * 0.075) * 3);
    b.line(gx, gy, gx + sway, gy - 5, 1);
    b.line(gx + 2, gy, gx + 2 + sway, gy - 4, 1);
    b.line(gx - 2, gy, gx - 2 + sway, gy - 3, 1);
  });
}

function drawOhekaCastle(b, frame) {
  // Starry twilight Gold Coast sky
  b.ditherGradV(0, 0, SPRITE_W, 24, 0.32, 0.06);
  b.star(10, 5, frame, 0);
  b.star(24, 9, frame, 1);
  b.star(74, 6, frame, 0);
  b.star(86, 11, frame, 1);
  b.star(48, 4, frame, 1);

  // Grand French Chateau facade with peaked turrets
  b.rect(20, 23, 56, 16, 1);
  // Left & Right peaked turrets
  b.rect(18, 16, 10, 23, 1);
  b.triangle(16, 16, 23, 7, 30, 16, 1);
  b.rect(68, 16, 10, 23, 1);
  b.triangle(66, 16, 73, 7, 80, 16, 1);
  // Central grand mansard pavilion
  b.rect(38, 14, 20, 25, 1);
  b.triangle(36, 14, 48, 6, 60, 14, 1);
  b.line(48, 3, 48, 7, 1);

  // Illuminated chateau windows
  for (let wx = 21; wx <= 73; wx += 6) {
    b.rect(wx, 26, 2, 4, 0);
    b.rect(wx, 32, 2, 4, 0);
  }
  b.rect(45, 17, 6, 4, frame % 2 === 0 ? 0 : 1);
  b.rect(45, 32, 6, 7, 0); // Grand arch entry

  // Reflecting pool & manicured hedge foreground
  b.rect(0, 39, SPRITE_W, 9, 1);
  b.rect(26, 41, 44, 6, 0);
  b.ditherRect(28, 42, 40, 4, frame % 2 === 0 ? 0.3 : 0.45);
  // Topiary bushes flanking pool
  [6, 14, 80, 88].forEach((hx) => {
    b.circle(hx, 39, 3, 1, true);
    b.set(hx - 1, 38, 0);
  });
}

function drawLirrCommuter(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 18, 0.2, 0.03);
  b.star(14, 6, frame, 0);
  b.star(80, 5, frame, 1);

  // Distant commuter town roofline
  const roofs = [
    [4, 22, 12], [20, 18, 14], [40, 21, 10], [58, 17, 16], [78, 20, 14],
  ];
  roofs.forEach(([rx, ry, rw]) => {
    b.ditherRect(rx, ry, rw, 34 - ry, 0.35);
  });

  // Elevated LIRR steel viaduct & piers
  b.rect(0, 34, SPRITE_W, 3, 1);
  for (let px = 6; px < SPRITE_W; px += 22) {
    b.rect(px, 37, 4, 11, 1);
  }

  // Blinking railroad crossing signal post on right
  b.rect(86, 20, 2, 14, 1);
  b.rect(83, 22, 8, 2, 1);
  if (frame % 2 === 0) {
    b.rect(83, 21, 2, 2, 1);
    b.set(84, 21, 0);
  } else {
    b.rect(89, 21, 2, 2, 1);
    b.set(90, 21, 0);
  }

  // Smoothly gliding 3-car LIRR M7/M9 Commuter Train!
  const trainX = ((frame * 12) % (SPRITE_W + 76)) - 68;
  for (let car = 0; car < 3; car++) {
    const cx = trainX + car * 23;
    b.rect(cx, 25, 21, 9, 1);
    b.rect(cx, 31, 21, 1, 0); // Commuter stripe
    for (let w = 2; w <= 16; w += 4) {
      b.rect(cx + w, 27, 3, 3, 0); // Glowing windows
    }
  }
  // Headlight beam cone
  b.ditherRect(trainX + 68, 28, 10, 4, 0.45);
}

function drawGreenportCarousel(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 14, 0.14, 0.02);
  b.cloud(14, 5, frame);
  b.gull(74, 7, frame);

  // Harbor water & wooden dock pilings
  b.water(37, frame, false);
  b.rect(0, 36, 72, 3, 1);
  for (let px = 8; px <= 68; px += 15) {
    b.rect(px, 39, 3, 9, 1);
  }
  // Right dock mooring piling with rope
  b.rect(82, 31, 4, 17, 1);
  b.rect(82, 33, 4, 1, 0);

  // Iconic Vintage Greenport Harbor Carousel Pavilion!
  b.rect(18, 20, 42, 16, 1);
  b.rect(20, 21, 38, 14, 0); // Open carousel stage
  // Conical striped spinning carousel roof!
  b.triangle(14, 20, 39, 7, 64, 20, 1);
  // Animated rotating roof stripes
  const stripeShift = frame % 2 === 0 ? 0 : 4;
  for (let sx = 20 + stripeShift; sx < 58; sx += 8) {
    b.line(39, 8, sx, 19, 0);
  }
  // Spinning pennant flag at peak
  b.line(39, 3, 39, 7, 1);
  b.rect(40, 3, frame % 2 === 0 ? 5 : 3, 2, 1);

  // Bobbing carousel horses & poles inside!
  for (let h = 0; h < 4; h++) {
    const hx = 24 + h * 9;
    const bob = (h + frame) % 2 === 0 ? 0 : -2;
    b.line(hx + 2, 21, hx + 2, 34, 1);
    b.rect(hx, 28 + bob, 5, 3, 1);
    b.rect(hx + 4, 26 + bob, 2, 2, 1);
  }
}

function drawKingsParkAsylum(b, frame) {
  // Eerie dithered twilight fog sky
  b.ditherGradV(0, 0, SPRITE_W, 24, 0.36, 0.08);
  // Crescent moon
  b.circle(80, 9, 4, 1, true);
  b.circle(82, 8, 4, 0, true);

  // Towering brick monolith silhouette (Building 93 style)
  b.rect(28, 12, 40, 28, 1);
  b.rect(36, 7, 24, 6, 1); // Stepped central crown
  b.rect(44, 4, 8, 3, 1);
  // Rows of hollow dark arched windows (some flickering mysteriously)
  for (let wy = 15; wy <= 31; wy += 5) {
    for (let wx = 31; wx <= 63; wx += 5) {
      const lit = (wx + wy) % 11 === 0 && frame % 4 === 2;
      b.rect(wx, wy, 2, 3, lit ? 1 : 0);
    }
  }
  b.rect(45, 33, 6, 7, 0); // Archway

  // Swaying gnarled dead trees flanking the grounds
  const sway = frame % 2 === 0 ? 0 : 1;
  // Left dead tree
  b.rect(11, 24, 3, 17, 1);
  b.line(12, 27, 5 + sway, 20, 1);
  b.line(13, 25, 19 + sway, 19, 1);
  b.line(12, 30, 7 + sway, 26, 1);
  // Right dead tree
  b.rect(81, 25, 3, 16, 1);
  b.line(82, 27, 75 + sway, 21, 1);
  b.line(83, 26, 89 + sway, 19, 1);

  // Drifting 1-bit Bayer mist layers at ground level
  b.rect(0, 40, SPRITE_W, 8, 1);
  const mistX = (frame * 6) % 24;
  for (let mx = -24; mx < SPRITE_W + 24; mx += 24) {
    b.ditherRect(mx + mistX, 36, 16, 5, 0.55);
    b.ditherRect(mx - mistX + 10, 41, 18, 4, 0.25);
  }
}

function drawBabylonPond(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 14, 0.14, 0.02);
  b.cloud(14, 5, frame);
  b.cloud(68, 7, frame);

  // Park willow & shade trees in background
  b.circle(14, 24, 8, 1, true);
  b.circle(22, 26, 6, 1, true);
  b.ditherRect(8, 22, 16, 8, 0.45);
  b.rect(13, 30, 3, 5, 1);

  // Iconic Argyle Park / Babylon Village Gazebo!
  b.triangle(54, 18, 70, 9, 86, 18, 1); // Octagonal roof
  b.rect(56, 18, 28, 2, 1);
  b.line(70, 6, 70, 9, 1); // Finial
  // Gazebo columns & railing
  b.rect(58, 20, 2, 14, 1);
  b.rect(69, 20, 2, 14, 1);
  b.rect(80, 20, 2, 14, 1);
  b.rect(56, 29, 28, 2, 1);
  b.rect(54, 33, 32, 3, 1);

  // Pond shoreline & animated duck pond water ripples
  b.rect(0, 34, SPRITE_W, 2, 1);
  b.water(36, frame, false);

  // Cute 1-bit swimming village duck gliding across the pond!
  const dx = 18 + (frame % 4) * 5;
  const dy = 40 + (frame % 2);
  b.rect(dx, dy, 6, 3, 1);
  b.rect(dx + 4, dy - 3, 3, 3, 1);
  b.set(dx + 7, dy - 2, 1); // Beak
  b.set(dx + 5, dy - 2, 0); // Eye
  // Expanding ripple behind duck
  b.line(dx - 5, dy + 3, dx - 1, dy + 3, 1);
}

function drawBayShoreFerry(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 15, 0.16, 0.02);
  b.gull(16, 7, frame);
  b.gull(72, 9, frame + 1);

  // Great South Bay water
  b.water(33, frame, true);

  // Harbor Ferry chugging across the bay!
  const fx = 24 + (frame % 2);
  const fy = 26 + (frame % 2 === 0 ? 0 : 1);
  // Hull
  b.rect(fx, fy + 6, 44, 6, 1);
  b.triangle(fx + 44, fy + 6, fx + 50, fy + 6, fx + 44, fy + 12, 1);
  b.rect(fx + 2, fy + 9, 41, 1, 0);
  // Passenger cabin & wheelhouse
  b.rect(fx + 6, fy, 32, 6, 1);
  for (let w = 9; w <= 32; w += 5) {
    b.rect(fx + w, fy + 2, 3, 2, 0);
  }
  b.rect(fx + 24, fy - 5, 11, 5, 1);
  b.rect(fx + 27, fy - 4, 6, 2, 0);
  // Smokestack
  b.rect(fx + 14, fy - 6, 4, 6, 1);

  // Rising 1-bit pixel smoke puffs drifting left!
  const pShift = frame * 3;
  b.circle(fx + 14 - (pShift % 12), fy - 10 - (frame % 2), 2, 1, true);
  b.ditherRect(fx + 5 - (pShift % 14), fy - 15, 6, 4, 0.5);
  b.ditherRect(fx - 4 - (pShift % 14), fy - 18, 5, 3, 0.35);

  // Wake foam trailing behind stern
  b.line(fx - 12, fy + 11, fx - 1, fy + 11, 1);
  b.line(fx - 8, fy + 13, fx + 2, fy + 13, 1);
}

function drawVineyardBarn(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 14, 0.14, 0.02);
  b.cloud(12, 5, frame);

  // Rustic North Fork Barn
  b.rect(12, 22, 28, 15, 1);
  b.triangle(10, 22, 26, 12, 42, 22, 1);
  b.rect(21, 27, 10, 10, 0); // Barn doors
  b.line(21, 27, 30, 36, 1);
  b.line(30, 27, 21, 36, 1);
  b.rect(24, 17, 4, 4, 0); // Hayloft window

  // Classic Farm Windmill with slowly turning 4-frame blades!
  const wx = 74;
  const wy = 16;
  b.line(wx - 4, 37, wx - 1, wy, 1);
  b.line(wx + 4, 37, wx + 1, wy, 1);
  b.line(wx - 3, 30, wx + 3, 30, 1);
  b.line(wx - 2, 23, wx + 2, 23, 1);
  const angle = (frame * Math.PI) / 4;
  for (let blade = 0; blade < 4; blade++) {
    const a = angle + (blade * Math.PI) / 2;
    const ex = wx + Math.cos(a) * 10;
    const ey = wy + Math.sin(a) * 10;
    b.line(wx, wy, ex, ey, 1);
    b.line(wx, wy, ex + Math.cos(a + 0.3) * 8, ey + Math.sin(a + 0.3) * 8, 1);
  }

  // Rolling Vineyard Trellis Rows foreground
  b.rect(0, 37, SPRITE_W, 11, 1);
  b.ditherRect(0, 38, SPRITE_W, 9, 0.25);
  for (let row = 0; row < 2; row++) {
    const ry = 40 + row * 4;
    b.line(0, ry, SPRITE_W, ry, 0);
    for (let post = 5 + row * 4; post < SPRITE_W; post += 10) {
      b.rect(post, ry - 2, 2, 3, 1);
    }
  }
}

function drawMainStreetMarquee(b, frame) {
  b.ditherGradV(0, 0, SPRITE_W, 14, 0.24, 0.05);
  b.star(10, 5, frame, 0);
  b.star(84, 6, frame, 1);

  // Historic Main Street brick theater facade
  b.rect(14, 12, 68, 30, 1);
  b.rect(20, 8, 56, 4, 1);
  // Decorative art-deco cornice stripes
  for (let x = 22; x <= 72; x += 4) {
    b.set(x, 10, 0);
  }
  // Vertical blade sign at top
  b.rect(45, 3, 6, 13, 1);
  b.rect(47, 5, 2, 2, frame % 2 === 0 ? 0 : 1);
  b.rect(47, 9, 2, 2, frame % 2 === 1 ? 0 : 1);

  // Classic glowing projecting Theater Marquee!
  b.rect(18, 17, 60, 14, 0);
  b.rect(19, 18, 58, 12, 1);
  b.rect(21, 20, 54, 8, 0); // Bright lit marquee sign face

  // Chasing 1-bit border marquee bulbs!
  for (let x = 19; x <= 76; x += 3) {
    const on = ((x / 3 + frame) & 1) === 0;
    b.set(x, 18, on ? 0 : 1);
    b.set(x, 29, on ? 1 : 0);
  }
  for (let y = 19; y <= 28; y += 3) {
    const on = ((y / 3 + frame) & 1) === 0;
    b.set(19, y, on ? 0 : 1);
    b.set(76, y, on ? 1 : 0);
  }

  // Pixel marquee letter blocks ("LI-16 LIVE")
  for (let x = 26; x <= 68; x += 6) {
    b.rect(x, 22, 4, 4, 1);
    b.set(x + 1, 23, 0);
  }

  // Box office & bustling Main Street sidewalk
  b.rect(43, 33, 10, 9, 0);
  b.rect(45, 34, 6, 4, 1);
  b.rect(24, 34, 8, 8, 0);
  b.rect(64, 34, 8, 8, 0);
  b.rect(0, 42, SPRITE_W, 6, 1);
  b.ditherRect(0, 43, SPRITE_W, 4, 0.3);
}

// =========================================================================
// TIER 2 — DETERMINISTIC 3-LAYER MODULAR COMPOSITOR (ALL OTHER 250+ TOWNS)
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
    b.ditherGradV(0, 0, SPRITE_W, 22, 0.3, 0.05);
    for (let i = 0; i < 6; i++) {
      b.star(rng.int(6, 90), rng.int(3, 16), frame, i);
    }
  } else {
    b.ditherGradV(0, 0, SPRITE_W, 16, 0.14, 0.02);
    if (skyStyle === 'clouds') {
      b.cloud(rng.int(4, 35), rng.int(4, 9), frame);
      b.cloud(rng.int(50, 82), rng.int(6, 12), frame);
    } else {
      b.gull(rng.int(10, 36), rng.int(6, 12), frame);
      b.gull(rng.int(52, 82), rng.int(5, 13), frame + 1);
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
    // Wooden bay dock + bobbing pixel sailboat
    const dockX = flip ? 58 : 0;
    b.rect(dockX, 32, 38, 3, 1);
    for (let p = dockX + 5; p < dockX + 35; p += 10) {
      b.rect(p, 35, 3, 13, 1);
    }
    const bx = flip ? 20 : 54;
    const bob = frame % 2 === 0 ? 0 : -1;
    b.rect(bx, 30 + bob, 16, 4, 1);
    b.rect(bx + 2, 34 + bob, 12, 1, 1);
    b.line(bx + 7, 17 + bob, bx + 7, 30 + bob, 1);
    b.triangle(bx + 8, 18 + bob, bx + 8, 28 + bob, bx + 16, 28 + bob, 1);
  } else if (heroProp === 'suburban_diner') {
    // Classic Long Island Chrome Diner + blinking neon sign!
    b.rect(18, 23, 60, 15, 1);
    b.rect(16, 21, 64, 3, 1); // Chrome roof trim
    b.rect(20, 22, 56, 1, 0);
    // Wide glowing diner windows
    for (let wx = 22; wx <= 66; wx += 11) {
      b.rect(wx, 26, 8, 6, 0);
      b.line(wx + 4, 26, wx + 4, 32, 1);
    }
    // Roof neon DINER pylon
    b.rect(36, 14, 24, 7, 1);
    b.rect(38, 16, 20, 3, frame % 2 === 0 ? 0 : 1);
    b.rect(40, 17, 16, 1, frame % 2 === 0 ? 1 : 0);
  } else if (heroProp === 'colonial_steeple') {
    // Historic Long Island village green & white-steeple colonial church
    b.rect(30, 25, 36, 13, 1);
    b.triangle(28, 25, 48, 17, 68, 25, 1);
    b.rect(43, 12, 10, 10, 1);
    b.triangle(44, 12, 48, 3, 52, 12, 1); // Tall steeple spire
    b.rect(46, 15, 4, 4, 0); // Belfry
    for (let wx = 34; wx <= 58; wx += 8) {
      b.rect(wx, 28, 4, 6, 0);
    }
    // Flanking village oaks
    b.circle(15, 29, 7, 1, true);
    b.rect(14, 34, 3, 5, 1);
    b.circle(81, 29, 7, 1, true);
    b.rect(80, 34, 3, 5, 1);
  } else if (heroProp === 'surf_waves') {
    // Dramatic curling ocean surf waves & boardwalk pavilion silhouette
    const sx = flip ? 68 : 12;
    b.circle(sx, 14, 6, 1, true); // Sun/Moon orb
    b.rect(sx - 6, 16, 13, 1, 0);
    b.rect(sx - 6, 18, 13, 1, 0);
    // Rolling double-crest surf line
    for (let x = 0; x < SPRITE_W; x++) {
      const waveY = Math.round(28 + Math.sin(x * 0.14 + frame * 1.1) * 3);
      b.rect(x, waveY, 1, 3, 1);
    }
  } else if (heroProp === 'pine_forest') {
    // Long Island Pine Barrens layered evergreen skyline
    for (let i = 0; i < 9; i++) {
      const tx = 6 + i * 11;
      const th = 12 + ((i * 7 + (station.seed || 1)) % 10);
      b.triangle(tx - 6, 38, tx, 38 - th, tx + 6, 38, 1);
      b.triangle(tx - 5, 33, tx, 33 - Math.round(th * 0.7), tx + 5, 33, 1);
      b.rect(tx - 1, 37, 2, 3, 1);
    }
  } else {
    // North Shore Coastal Bluff + estate roof silhouette
    for (let x = 0; x < SPRITE_W; x++) {
      const h = Math.round(27 + Math.sin(x * 0.065) * 4);
      b.rect(x, h, 1, 36 - h, 1);
      b.ditherRect(x, h + 2, 1, 36 - h, 0.3);
    }
    b.rect(36, 18, 24, 9, 1);
    b.triangle(34, 18, 48, 12, 62, 18, 1);
    for (let wx = 39; wx <= 55; wx += 5) {
      b.rect(wx, 21, 2, 3, 0);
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
    b.water(35, frame, heroProp === 'surf_waves');
  } else if (fgStyle === 'lamps') {
    b.rect(0, 38, SPRITE_W, 10, 1);
    b.ditherRect(0, 39, SPRITE_W, 8, 0.25);
    [10, 84].forEach((lx) => {
      b.rect(lx, 24, 2, 15, 1);
      b.rect(lx - 2, 23, 6, 2, 1);
      if (frame % 2 === 0) {
        b.ditherRect(lx - 5, 25, 12, 6, 0.35);
      }
    });
  } else {
    b.rect(0, 38, SPRITE_W, 10, 1);
    b.ditherRect(0, 39, SPRITE_W, 8, 0.35);
    const sway = frame % 2 === 0 ? -1 : 1;
    for (let gx = 4; gx < SPRITE_W; gx += 8) {
      b.line(gx, 38, gx + sway, 34, 1);
      b.line(gx + 3, 38, gx + 3 + sway, 35, 1);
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

  /**
   * Pulls ONLY the two 1-bit colors directly from active CSS variables
   * (--screen-fg for lit pixels, --screen-bg for unlit pixels).
   */
  syncPaletteFromCss() {
    const styles = getComputedStyle(document.documentElement);
    const fg = styles.getPropertyValue('--screen-fg').trim();
    const bg = styles.getPropertyValue('--screen-bg').trim();
    if (fg) this.fgColor = fg;
    if (bg) this.bgColor = bg;
    this.dirty = true;
    this.drawNow();
  }

  /**
   * Called by the audio engine on every quarter-note beat so sprite motion
   * locks tightly to the station's GBA groove (advancing every half-note / 2 beats).
   */
  onBeat(beatInBar) {
    if (beatInBar % 2 === 0) {
      this.frame = (this.frame + 1) % 4;
      this.dirty = true;
      this.drawNow();
    }
  }

  /**
   * Gentle tempo-synced idle animation when paused so the display still breathes at station BPM.
   */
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
      default:
        drawModularScene(b, this.station || { id: 'default', biome: 'south_shore_bay', seed: 1 }, this.frame);
    }

    // Flush strict 2-color 1-bit buffer directly onto 96×48 canvas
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
