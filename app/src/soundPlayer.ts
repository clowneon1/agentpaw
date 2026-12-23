// Plays the sounds from sounds.ts. The audio device is let go soon after the last sound.

import { SOUNDS, allowed, gainFor, type SoundId, type SoundSettings } from "./sounds";

const REST_AFTER_MS = 1500;
let ctx: AudioContext | null = null;
let rest = 0;

/** Plays a sound at this volume, whatever the settings say. Used by the Sounds tab's Play. */
export function preview(id: SoundId, volume: number) {
  try {
    ctx ??= new AudioContext();
    const audio = ctx;
    window.clearTimeout(rest);
    audio.resume().catch(() => {});
    const start = audio.currentTime + 0.02;
    let end = 0;
    for (const note of SOUNDS[id].notes) {
      const tone = audio.createOscillator();
      const level = audio.createGain();
      const from = start + note.at;
      tone.frequency.setValueAtTime(note.hz, from);
      if (note.to) tone.frequency.exponentialRampToValueAtTime(note.to, from + note.secs);
      // A quick rise and a long fade, like a soft bell.
      const peak = Math.max(0.0001, note.loud * gainFor(volume));
      level.gain.setValueAtTime(0.0001, from);
      level.gain.exponentialRampToValueAtTime(peak, from + 0.015);
      level.gain.exponentialRampToValueAtTime(0.0001, from + note.secs);
      tone.connect(level).connect(audio.destination);
      tone.start(from);
      tone.stop(from + note.secs);
      end = Math.max(end, note.at + note.secs);
    }
    rest = window.setTimeout(() => audio.suspend().catch(() => {}), end * 1000 + REST_AFTER_MS);
  } catch {
    // No audio device: the pet stays quiet.
  }
}

/** Plays a sound if the settings allow it. */
export function playSound(id: SoundId | null, settings: SoundSettings) {
  if (id && allowed(id, settings)) preview(id, settings.volume);
}
