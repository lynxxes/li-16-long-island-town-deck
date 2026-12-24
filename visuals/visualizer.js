/**
 * LI-16 Live 16-Bit Segmented LED/Pixel Spectrum Visualizer
 * Renders 20 segmented columns with smooth falling peak-hold caps.
 */

const W = 160;
const H = 26;
const NUM_BARS = 20;
const SEGMENTS = 8;

export class SpectrumVisualizer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    this.palette = null;
    this.levels = new Float32Array(NUM_BARS);
    this.peaks = new Float32Array(NUM_BARS);
    this.freqData = null;
    this.phase = 0;
  }

  setPalette(canvasPalette) {
    this.palette = canvasPalette;
  }

  render(dtSec, analyser, isPlaying) {
    if (!this.palette) return;
    this.phase += dtSec;

    const ctx = this.ctx;
    const pal = this.palette;

    ctx.fillStyle = pal.near;
    ctx.fillRect(0, 0, W, H);

    // Compute normalized bar heights 0..1
    if (isPlaying && analyser) {
      if (!this.freqData || this.freqData.length !== analyser.frequencyBinCount) {
        this.freqData = new Uint8Array(analyser.frequencyBinCount);
      }
      analyser.getByteFrequencyData(this.freqData);

      const binCount = this.freqData.length;
      for (let i = 0; i < NUM_BARS; i++) {
        // Logarithmic-ish bin distribution across musical GBA spectrum (40Hz..7.5kHz)
        const startBin = Math.floor(Math.pow(i / NUM_BARS, 1.55) * (binCount * 0.62)) + 1;
        const endBin = Math.max(
          startBin + 1,
          Math.floor(Math.pow((i + 1) / NUM_BARS, 1.55) * (binCount * 0.62)) + 1
        );
        let sum = 0;
        let count = 0;
        for (let b = startBin; b < Math.min(binCount, endBin); b++) {
          sum += this.freqData[b];
          count++;
        }
        const avg = count > 0 ? sum / count / 255 : 0;
        // Slight presence boost on upper bars so melodies sparkle visually
        const boosted = Math.min(1, avg * (1.08 + (i / NUM_BARS) * 0.55));
        this.levels[i] = boosted > this.levels[i] ? boosted : this.levels[i] * 0.8 + boosted * 0.2;
      }
    } else {
      // Calm idle breathing meter when paused
      for (let i = 0; i < NUM_BARS; i++) {
        const idle = 0.08 + 0.07 * (0.5 + 0.5 * Math.sin(this.phase * 2.1 + i * 0.45));
        this.levels[i] = this.levels[i] * 0.86 + idle * 0.14;
      }
    }

    const padX = 2;
    const gapX = 2;
    const barW = Math.floor((W - padX * 2 - gapX * (NUM_BARS - 1)) / NUM_BARS);
    const segH = 2;
    const segGap = 1;
    const baseY = H - 2;

    for (let i = 0; i < NUM_BARS; i++) {
      const val = Math.max(0, Math.min(1, this.levels[i]));
      const activeSegs = Math.round(val * SEGMENTS);

      if (activeSegs >= this.peaks[i]) {
        this.peaks[i] = activeSegs;
      } else {
        this.peaks[i] = Math.max(0, this.peaks[i] - dtSec * 6.5);
      }

      const x = padX + i * (barW + gapX);

      // Draw faint recessed LED matrix slots
      for (let s = 0; s < SEGMENTS; s++) {
        const y = baseY - (s + 1) * (segH + segGap) + segGap;
        ctx.fillStyle = pal.far;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(x, y, barW, segH);
      }
      ctx.globalAlpha = 1.0;

      // Draw active lit LED bricks
      for (let s = 0; s < activeSegs; s++) {
        const y = baseY - (s + 1) * (segH + segGap) + segGap;
        if (s >= SEGMENTS - 2) {
          ctx.fillStyle = pal.barHigh;
        } else if (s >= SEGMENTS - 5) {
          ctx.fillStyle = pal.barMid;
        } else {
          ctx.fillStyle = pal.barLow;
        }
        ctx.fillRect(x, y, barW, segH);
      }

      // Draw crisp peak-hold cap
      const peakIdx = Math.min(SEGMENTS - 1, Math.floor(this.peaks[i]));
      if (peakIdx > 0 && isPlaying) {
        const py = baseY - (peakIdx + 1) * (segH + segGap) + segGap;
        ctx.fillStyle = pal.peak;
        ctx.fillRect(x, py, barW, 1);
      }
    }
  }
}
