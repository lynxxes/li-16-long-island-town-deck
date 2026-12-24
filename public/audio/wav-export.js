/**
 * LI-16 Broadcast-Ready 30-Second Stereo WAV Exporter
 *
 * Uses OfflineAudioContext (44.1kHz stereo) to render the exact deterministic
 * GBA procedural synth bus + active environmental foley bus, applies broadcast
 * peak normalization with soft-clip protection (zero digital clipping), and
 * encodes a standard 16-bit PCM .wav file.
 */

import { composeTrack } from './composer.js';
import {
  createGbaMasterChain,
  playBass,
  playDrum,
  triggerArp,
  triggerChord,
  triggerLead,
} from './instruments.js';
import { startBiomeFoley } from './foley.js';
import { formatSeedCode } from './prng.js';

function encodeWav16BitStereo(audioBuffer) {
  const numChannels = 2;
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;

  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;

  // Measure true peak across both channels for broadcast-ready normalization without clipping
  let maxPeak = 0.0001;
  for (let i = 0; i < numFrames; i++) {
    const aL = Math.abs(left[i]);
    const aR = Math.abs(right[i]);
    if (aL > maxPeak) maxPeak = aL;
    if (aR > maxPeak) maxPeak = aR;
  }

  // Target peak ceiling at -0.8 dBFS (~0.912) so exported WAV is loud, warm, and never clips
  const targetPeak = 0.912;
  const normGain = Math.min(2.2, targetPeak / maxPeak);

  // Subtle 40ms fade-out at the very end of the 30s bounce for clean video editing
  const fadeSamples = Math.min(numFrames, Math.floor(sampleRate * 0.04));

  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    let env = 1.0;
    if (i >= numFrames - fadeSamples) {
      env = (numFrames - 1 - i) / fadeSamples;
    }

    // Soft tanh safety ceiling prevents any possible sample clipping
    const sL = Math.max(-0.98, Math.min(0.98, Math.tanh(left[i] * normGain * 1.04) / Math.tanh(1.04))) * env;
    const sR = Math.max(-0.98, Math.min(0.98, Math.tanh(right[i] * normGain * 1.04) / Math.tanh(1.04))) * env;

    view.setInt16(offset, Math.round(sL * 32767), true);
    view.setInt16(offset + 2, Math.round(sR * 32767), true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function export30sWav(station, seedNumber, foleyEnabled = true, foleyVolume = 0.55) {
  const sampleRate = 44100;
  const durationSec = 30.0;
  const totalFrames = Math.ceil(sampleRate * durationSec);

  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const offlineCtx = new OfflineCtx(2, totalFrames, sampleRate);

  const track = composeTrack(station, seedNumber);
  const master = createGbaMasterChain(offlineCtx, track.bpm, false);
  master.foleyInput.gain.setValueAtTime(foleyEnabled ? foleyVolume * 0.72 : 0.0001, 0);

  // Schedule procedural environmental foley for the full 30 seconds
  if (foleyEnabled) {
    startBiomeFoley(offlineCtx, master.foleyInput, station, seedNumber, durationSec);
  }

  // Schedule exact deterministic GBA track starting on Beat 1 (t = 0.01s)
  const stepDur = 60 / track.bpm / 4;
  const inst = track.instruments;
  let t = 0.01;
  let stepIdx = 0;

  while (t < durationSec - 0.04) {
    const isOffSixteenth = stepIdx % 2 === 1;
    const swingShift = isOffSixteenth ? stepDur * track.swing * 0.65 : 0;
    const playTime = t + swingShift;

    if (playTime < durationSec - 0.04) {
      const ev = track.steps[stepIdx];
      for (const c of ev.chords) {
        triggerChord(offlineCtx, master.musicInput, inst.chords, c.notes, playTime, c.durSteps * stepDur, c.vel, null);
      }
      for (const b of ev.bass) {
        playBass(offlineCtx, master.musicInput, inst.bass, b.midi, playTime, b.durSteps * stepDur, b.vel, null);
      }
      for (const a of ev.arp) {
        triggerArp(offlineCtx, master.musicInput, inst.arp, a.midi, playTime, a.durSteps * stepDur, a.vel, null);
      }
      for (const l of ev.lead) {
        triggerLead(offlineCtx, master.musicInput, inst.lead, l.midi, playTime, l.durSteps * stepDur, l.vel, null);
      }
      for (const d of ev.drums) {
        playDrum(offlineCtx, master.musicInput, d.piece, playTime, d.vel, null);
      }
    }

    t += stepDur;
    stepIdx = (stepIdx + 1) % track.totalSteps;
  }

  const rendered = await offlineCtx.startRendering();
  const wavBlob = encodeWav16BitStereo(rendered);
  const seedTag = formatSeedCode(seedNumber).replace('#', '');
  const filename = `LI-16_${station.id}_seed-${seedTag}.wav`;

  const url = URL.createObjectURL(wavBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return { filename, sizeBytes: wavBlob.size };
}
