// Every sound is synthesised with WebAudio: an engine drone that follows the
// throttle, wind that follows the speed, and short cues for rings, landings and
// crashes. No audio files, no network. Everything is guarded, so a browser
// without audio (or a headless screenshot run) simply stays silent.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windSource = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return ctx !== null;
    started = true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();

      const noiseLength = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      windSource = ctx.createBufferSource();
      windSource.buffer = buffer;
      windSource.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
      windSource.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, at, dur, type, volume) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    } catch {
      // A cue that fails to play is never worth breaking the game over.
    }
  }

  return {
    /** Call from the first user gesture; browsers block audio before one. */
    unlock() {
      if (ensure() && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    /** Continuous engine and wind, called every frame while flying. */
    update(throttle, speedKts, flying) {
      if (!ctx || muted) return;
      try {
        const now = ctx.currentTime;
        const rpm = 42 + throttle * 58 + speedKts * 0.12;
        engineOsc.frequency.setTargetAtTime(rpm, now, 0.08);
        engineGain.gain.setTargetAtTime(flying ? 0.045 + throttle * 0.05 : 0.02, now, 0.1);
        windFilter.frequency.setTargetAtTime(320 + speedKts * 4, now, 0.1);
        windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speedKts * 0.00045) : 0, now, 0.15);
      } catch {
        // Keep flying even if the audio graph throws.
      }
    },
    ring(perfect) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(880, now, 0.22, 'sine', 0.16);
      tone(1318, now + 0.07, 0.28, 'sine', 0.14);
      if (perfect) tone(1760, now + 0.14, 0.34, 'sine', 0.12);
    },
    fuel() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(523, now, 0.16, 'triangle', 0.14);
      tone(784, now + 0.09, 0.2, 'triangle', 0.12);
    },
    thud() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      tone(140, now, 0.18, 'sine', 0.22);
      tone(90, now + 0.05, 0.22, 'sine', 0.18);
    },
    crash() {
      if (!ctx || muted) return;
      try {
        const now = ctx.currentTime;
        const length = ctx.sampleRate * 0.5;
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = 0.3;
        source.connect(gain).connect(ctx.destination);
        source.start(now);
        tone(70, now, 0.4, 'sine', 0.25);
      } catch {
        // Silence is better than a crash inside the crash sound.
      }
    },
    fanfare() {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, now + i * 0.11, 0.3, 'triangle', 0.15));
    },
  };
}
