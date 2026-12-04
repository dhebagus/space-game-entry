// Synthesised sound only: every effect is an oscillator through a gain envelope, no audio
// file anywhere. The context is created lazily on the first user gesture, so browsers that
// block autoplay never throw.

const NOTES = { ping: 880, pickup: 660, coin: 990, alarm: 220, done: [523, 659, 784, 1047] };

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function tone(freq, seconds, type, volume, when) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const start = ctx.currentTime + (when ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  function sweep(from, to, seconds, type, volume) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call on the first key or click so later effects have a live context. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    scan() {
      sweep(1200, 440, 0.5, 'sine', 0.12);
    },
    pickup() {
      tone(NOTES.pickup, 0.12, 'triangle', 0.14);
      tone(NOTES.coin, 0.18, 'triangle', 0.1, 0.07);
    },
    survey() {
      tone(NOTES.ping, 0.25, 'sine', 0.14);
      tone(NOTES.ping * 1.5, 0.3, 'sine', 0.1, 0.12);
    },
    mission() {
      NOTES.done.forEach((freq, index) => tone(freq, 0.35, 'triangle', 0.13, index * 0.11));
    },
    hit() {
      sweep(180, 60, 0.25, 'sawtooth', 0.16);
    },
    alarm() {
      tone(NOTES.alarm, 0.3, 'square', 0.07);
      tone(NOTES.alarm, 0.3, 'square', 0.07, 0.35);
    },
    dock() {
      tone(392, 0.2, 'sine', 0.12);
      tone(523, 0.3, 'sine', 0.12, 0.15);
    },
    thrust() {
      sweep(90, 70, 0.18, 'sawtooth', 0.04);
    },
  };
}
