/**
 * LI-16 Strict 1-Bit Hardware Boot Screen Renderer (128×96 Native)
 *
 * Timeline (2.2s total):
 *   0.00s – 0.20s: LCD polarization flash (CSS layer blooms open)
 *   0.20s – 1.00s: Crisp 1-bit "LI-16" pixel logo drops in with single-pixel settle bounce
 *   1.00s – 1.60s: Diagonal 1-bit pixel glint sweeps across logo in sync with GBA chime
 *   1.60s – 2.20s: Sub-label "LONG ISLAND TOWN DECK" snaps in before handing off to NOW_PLAYING
 */

const W = 128;
const H = 96;

// Chunky 7-row retro handheld logo glyphs (rendered at 2x pixel scale = 14px tall)
const LOGO_GLYPHS = {
  L: [
    '110000',
    '110000',
    '110000',
    '110000',
    '110000',
    '111111',
    '111111',
  ],
  I: [
    '111111',
    '001100',
    '001100',
    '001100',
    '001100',
    '001100',
    '111111',
  ],
  '-': [
    '00000',
    '00000',
    '00000',
    '11111',
    '11111',
    '00000',
    '00000',
  ],
  '1': [
    '001100',
    '011100',
    '111100',
    '001100',
    '001100',
    '001100',
    '111111',
  ],
  '6': [
    '011110',
    '110000',
    '110000',
    '111110',
    '110011',
    '110011',
    '011110',
  ],
};

// Crisp 3×5 1-bit pixel bitmap font for sub-label "LONG ISLAND TOWN DECK"
const TINY_FONT = {
  A: ['010', '101', '111', '101', '101'],
  C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  G: ['011', '100', '101', '101', '011'],
  I: ['111', '010', '010', '010', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  N: ['101', '111', '111', '101', '101'],
  O: ['010', '101', '101', '101', '010'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  W: ['101', '101', '111', '111', '101'],
  ' ': ['00', '00', '00', '00', '00'],
};

export class BootScreenRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.fgColor = '#7fe3cc';
    this.bgColor = '#10242e';
  }

  syncPaletteFromCss() {
    const styles = getComputedStyle(document.documentElement);
    const fg = styles.getPropertyValue('--screen-fg').trim();
    const bg = styles.getPropertyValue('--screen-bg').trim();
    if (fg) this.fgColor = fg;
    if (bg) this.bgColor = bg;
  }

  renderFrame(elapsedSec) {
    const ctx = this.ctx;
    ctx.fillStyle = this.bgColor;
    ctx.fillRect(0, 0, W, H);

    if (elapsedSec < 0.16) return;

    // 1. Compute drop-in Y with crisp single-pixel settle bounce (0.20s -> 1.00s)
    const targetY = 30;
    let logoY = targetY;

    if (elapsedSec < 0.82) {
      const p = Math.max(0, Math.min(1, (elapsedSec - 0.18) / 0.64));
      // Smooth cubic ease-out drop from above screen
      const eased = 1 - Math.pow(1 - p, 3);
      logoY = Math.round(-20 + (targetY + 21) * eased); // lands at targetY + 1
    } else if (elapsedSec < 0.94) {
      // Single-pixel settle bounce!
      logoY = targetY + 1;
    } else {
      logoY = targetY;
    }

    // 2. Diagonal 1-bit pixel glint sweep across logo (1.00s -> 1.60s)
    const glintActive = elapsedSec >= 1.0 && elapsedSec <= 1.62;
    const glintProgress = glintActive ? (elapsedSec - 1.0) / 0.6 : -1;
    const glintDiagPos = -16 + glintProgress * 118;

    const chars = ['L', 'I', '-', '1', '6'];
    const scale = 2;
    const spacing = 3;
    const totalW =
      chars.reduce((acc, ch) => acc + LOGO_GLYPHS[ch][0].length * scale, 0) +
      spacing * (chars.length - 1);
    const startX = Math.floor((W - totalW) / 2);

    ctx.fillStyle = this.fgColor;
    let cursorX = startX;

    for (const ch of chars) {
      const rows = LOGO_GLYPHS[ch];
      for (let ry = 0; ry < rows.length; ry++) {
        for (let rx = 0; rx < rows[ry].length; rx++) {
          if (rows[ry][rx] !== '1') continue;
          const px = cursorX + rx * scale;
          const py = logoY + ry * scale;

          // Inside diagonal glint strip: carve crisp 1-bit inverted highlight!
          if (glintActive) {
            const diag = (px - startX) + (py - logoY) * 1.1;
            const inGlint = Math.abs(diag - glintDiagPos) < 4.5;
            if (inGlint) {
              // Checkerboard 1-bit glint shimmer inside lit pixels
              for (let sy = 0; sy < scale; sy++) {
                for (let sx = 0; sx < scale; sx++) {
                  if (((px + sx + py + sy) & 1) === 1) {
                    ctx.fillRect(px + sx, py + sy, 1, 1);
                  }
                }
              }
              continue;
            }
          }

          ctx.fillRect(px, py, scale, scale);
        }
      }
      cursorX += rows[0].length * scale + spacing;
    }

    // 1-bit pixel sparkle glint at top-right corner of "6" right at chime peak (1.28s–1.56s)
    if (elapsedSec >= 1.26 && elapsedSec <= 1.58) {
      const sx = startX + totalW + 3;
      const sy = logoY - 2;
      const big = elapsedSec >= 1.32 && elapsedSec <= 1.48;
      ctx.fillStyle = this.fgColor;
      ctx.fillRect(sx, sy, 1, 1);
      ctx.fillRect(sx - 1, sy, 1, 1);
      ctx.fillRect(sx + 1, sy, 1, 1);
      ctx.fillRect(sx, sy - 1, 1, 1);
      ctx.fillRect(sx, sy + 1, 1, 1);
      if (big) {
        ctx.fillRect(sx - 2, sy, 1, 1);
        ctx.fillRect(sx + 2, sy, 1, 1);
        ctx.fillRect(sx, sy - 2, 1, 1);
        ctx.fillRect(sx, sy + 2, 1, 1);
      }
    }

    // 3. Snap in crisp 1-bit sub-label "LONG ISLAND TOWN DECK" (1.60s -> 2.20s)
    if (elapsedSec >= 1.6) {
      const lineY = logoY + 20;
      ctx.fillStyle = this.fgColor;
      // Thin dotted 1-bit divider rule
      for (let x = 20; x < W - 20; x += 2) {
        ctx.fillRect(x, lineY, 1, 1);
      }

      const label = 'LONG ISLAND TOWN DECK';
      let labelW = 0;
      for (let i = 0; i < label.length; i++) {
        const g = TINY_FONT[label[i]] || TINY_FONT[' '];
        labelW += g[0].length + (i < label.length - 1 ? 1 : 0);
      }
      let tx = Math.floor((W - labelW) / 2);
      const ty = lineY + 6;

      for (let i = 0; i < label.length; i++) {
        const g = TINY_FONT[label[i]] || TINY_FONT[' '];
        for (let gy = 0; gy < g.length; gy++) {
          for (let gx = 0; gx < g[gy].length; gx++) {
            if (g[gy][gx] === '1') {
              ctx.fillRect(tx + gx, ty + gy, 1, 1);
            }
          }
        }
        tx += g[0].length + 1;
      }
    }
  }
}
