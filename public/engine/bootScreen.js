/**
 * LI-16 Strict 1-Bit Hardware Boot Screen Renderer (128×96 Native)
 *
 * Timeline (2.2s+):
 *   0.00s – 0.20s: LCD polarization flash (CSS layer blooms open)
 *   0.20s – 1.00s: Crisp 1-bit "LI-16" pixel logo drops in with single-pixel settle bounce
 *   1.00s – 1.60s: Diagonal 1-bit pixel glint sweeps across logo in sync with GBA chime
 *   1.60s – 2.20s: Sub-label "LONG ISLAND TOWN DECK" snaps in
 *   Live overlay:  1-bit "LOADING SOUNDFONT..." pixel progress bar synced to smplr GM bank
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

// Crisp 3×5 1-bit pixel bitmap font for boot sub-label & soundfont loading bar
const TINY_FONT = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['011', '100', '100', '100', '011'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['011', '100', '101', '101', '011'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '101', '101', '101'],
  N: ['101', '111', '111', '101', '101'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['101', '101', '111', '111', '101'],
  Y: ['101', '101', '010', '010', '010'],
  '.': ['0', '0', '0', '0', '1'],
  ' ': ['00', '00', '00', '00', '00'],
};

function drawTinyCentered(ctx, text, y) {
  const str = String(text || '').toUpperCase();
  let labelW = 0;
  for (let i = 0; i < str.length; i++) {
    const g = TINY_FONT[str[i]] || TINY_FONT[' '];
    labelW += g[0].length + (i < str.length - 1 ? 1 : 0);
  }
  let tx = Math.floor((W - labelW) / 2);
  for (let i = 0; i < str.length; i++) {
    const g = TINY_FONT[str[i]] || TINY_FONT[' '];
    for (let gy = 0; gy < g.length; gy++) {
      for (let gx = 0; gx < g[gy].length; gx++) {
        if (g[gy][gx] === '1') {
          ctx.fillRect(tx + gx, y + gy, 1, 1);
        }
      }
    }
    tx += g[0].length + 1;
  }
}

export class BootScreenRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.fgColor = '#7fe3cc';
    this.bgColor = '#10242e';
    this.loadProgress = 0;
    this.loadLabel = 'LOADING SOUNDFONT...';
  }

  syncPaletteFromCss() {
    const styles = getComputedStyle(document.documentElement);
    const fg = styles.getPropertyValue('--screen-fg').trim();
    const bg = styles.getPropertyValue('--screen-bg').trim();
    if (fg) this.fgColor = fg;
    if (bg) this.bgColor = bg;
  }

  setLoadProgress(progress, label = 'LOADING SOUNDFONT...') {
    this.loadProgress = Math.max(0, Math.min(1, Number(progress) || 0));
    this.loadLabel = label || 'LOADING SOUNDFONT...';
  }

  renderFrame(elapsedSec) {
    const ctx = this.ctx;
    ctx.fillStyle = this.bgColor;
    ctx.fillRect(0, 0, W, H);

    if (elapsedSec < 0.16) return;

    // 1. Drop-in Y with crisp single-pixel settle bounce (0.20s -> 1.00s)
    const targetY = 24;
    let logoY = targetY;

    if (elapsedSec < 0.82) {
      const p = Math.max(0, Math.min(1, (elapsedSec - 0.18) / 0.64));
      const eased = 1 - Math.pow(1 - p, 3);
      logoY = Math.round(-20 + (targetY + 21) * eased);
    } else if (elapsedSec < 0.94) {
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

          if (glintActive) {
            const diag = (px - startX) + (py - logoY) * 1.1;
            const inGlint = Math.abs(diag - glintDiagPos) < 4.5;
            if (inGlint) {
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

    // 1-bit pixel sparkle glint at top-right corner of "6" right at chime peak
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

    // 3. Snap in crisp 1-bit sub-label "LONG ISLAND TOWN DECK" (1.60s+)
    if (elapsedSec >= 1.55) {
      const lineY = logoY + 19;
      ctx.fillStyle = this.fgColor;
      for (let x = 20; x < W - 20; x += 2) {
        ctx.fillRect(x, lineY, 1, 1);
      }
      drawTinyCentered(ctx, 'LONG ISLAND TOWN DECK', lineY + 5);
    }

    // 4. Crisp 1-bit "LOADING SOUNDFONT..." Pixel Progress Bar (bottom of boot LCD)
    if (elapsedSec >= 0.45) {
      ctx.fillStyle = this.fgColor;
      const labelY = 71;
      drawTinyCentered(ctx, this.loadLabel, labelY);

      const barX = 18;
      const barY = 79;
      const barW = 92;
      const barH = 7;

      // 1-bit outer frame
      ctx.fillRect(barX, barY, barW, 1);
      ctx.fillRect(barX, barY + barH - 1, barW, 1);
      ctx.fillRect(barX, barY, 1, barH);
      ctx.fillRect(barX + barW - 1, barY, 1, barH);

      // Segmented retro pixel blocks inside frame
      const visualPct = Math.max(this.loadProgress, Math.min(0.92, (elapsedSec - 0.45) / 1.8));
      const innerMax = barW - 4;
      const fillW = Math.round(innerMax * visualPct);
      for (let x = 0; x < fillW; x++) {
        // 1px vertical gap every 4px for authentic LCD block segments
        if (x % 4 !== 3) {
          ctx.fillRect(barX + 2 + x, barY + 2, 1, barH - 4);
        }
      }
    }
  }
}
