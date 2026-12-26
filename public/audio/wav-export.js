/**
 * LI-16 Broadcast-Ready 30-Second Stereo WAV Exporter
 *
 * Uses OfflineAudioContext (44.1kHz stereo) to render the exact deterministic
 * 6-channel GBA orchestral synth bus (including hot dry drumBus, 40ms micro-ducked
 * Harmonic Bed, Golden Sun stereo delay on Leads & Bells, and Town DNA Signature SFX),
 * applies broadcast peak normalization with zero clipping, and encodes a 16-bit PCM .wav.
 */

import { composeTrack } from './composer.js';
import {
  createGbaMasterChain,
  playBass,
  playDrum,
  triggerArp,
  triggerChord,
  triggerCounter,
  triggerLead,
} from './instruments.js';
import { startBiomeFoley, triggerSignatureSfx } from './foley.js';
import { formatSeedCode } from './prng.js';

function encodeWav16BitStereo(audioBuffer) {
  const numChannels = 2;
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;

  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;

  let maxPeak = 0.0001;
  for (let i = 0; i < numFrames; i++) {
    const aL = Math.abs(left[i]);
    const aR = Math.abs(right[i]);
    if (aL > maxPeak) maxPeak = aL;
    if (aR > maxPeak) maxPeak = aR;
  }

  // Broadcast ceiling at -0.8 dBFS (~0.912) with soft tanh ceiling (zero clipping)
  const targetPeak = 0.912;
  const normGain = Math.min(2.2, targetPeak / maxPeak);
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
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    let env = 1.0;
    if (i >= numFrames - fadeSamples) {
      env = (numFrames - 1 - i) / fadeSamples;
    }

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

  if (foleyEnabled) {
    startBiomeFoley(offlineCtx, master.foleyInput, station, seedNumber, durationSec);
  }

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
        triggerChord(offlineCtx, master.chordBedInput, inst.chords, c.notes, playTime, c.durSteps * stepDur, c.vel, null);
      }
      for (const b of ev.bass) {
        playBass(offlineCtx, master.musicInput, inst.bass, b.midi, playTime, b.durSteps * stepDur, b.vel, null);
      }
      for (const a of ev.arp) {
        triggerArp(offlineCtx, master.arpInput, master.delaySendInput, inst.arp, a.midi, playTime, a.durSteps * stepDur, a.vel, null);
      }
      for (const l of ev.lead) {
        const voice = l.voiceOverride === 'bridge' && inst.bridgeLead ? inst.bridgeLead : inst.lead;
        triggerLead(offlineCtx, master.musicInput, master.delaySendInput, voice, l.midi, playTime, l.durSteps * stepDur, l.vel, null);
      }
      if (ev.counter) {
        for (const ct of ev.counter) {
          const counterVoice = ct.gmOverride || inst.counter;
          const counterVel = ct.isRegionalLeitmotif ? ct.vel * 0.85 : ct.vel;
          triggerCounter(offlineCtx, master.musicInput, master.delaySendInput, counterVoice, ct.midi, playTime, ct.durSteps * stepDur, counterVel, null);
        }
      }
      if (ev.drums.length) {
        let shouldDuck = false;
        for (const d of ev.drums) {
          playDrum(offlineCtx, master.drumBus, d.piece, playTime, d.vel, null, {
            midi: d.midi,
            isFill: Boolean(d.isFill),
          });
          if (d.piece === 'kick' || d.piece === 'snare' || d.piece === 'marchSnare' || (d.piece === 'timpani' && d.vel >= 0.72)) {
            shouldDuck = true;
          }
        }
        if (shouldDuck) {
          master.duckChordBed(playTime, 0.748);
        }
      }
      if (ev.sfx && foleyEnabled) {
        triggerSignatureSfx(offlineCtx, master.foleyInput, ev.sfx, playTime, null);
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
