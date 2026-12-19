// Synthesised sound: engine hum, wind, ring chimes, thumps. No audio files.
// One job: own the WebAudio graph; everything starts on the first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    // Engine: a low sawtooth through a muffling filter, pitch follows throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    // Wind: looping filtered noise, louder as speed builds.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(master);
    windSource.start();
    return true;
  }

  function tone(freq, seconds, type = 'sine', volume = 0.22, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  return {
    get muted() { return muted; },
    unlock() { ensureStarted(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    // Called every frame while flying.
    updateEngine(throttle, speed, flying) {
      if (!ctx) return;
      const target = flying ? 0.05 + throttle * 0.11 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      engineOsc.frequency.setTargetAtTime(48 + throttle * 74 + speed * 0.22, ctx.currentTime, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.16, speed * 0.0016) : 0, ctx.currentTime, 0.2);
    },
    ringChime(centering) {
      tone(880, 0.28, 'sine', 0.2);
      tone(centering > 0.72 ? 1568 : 1175, 0.42, 'sine', 0.2, null, 0.09);
    },
    pickup() { tone(523, 0.18, 'triangle', 0.24); tone(784, 0.3, 'triangle', 0.24, null, 0.1); },
    delivery() { [659, 880, 1109].forEach((f, i) => tone(f, 0.34, 'triangle', 0.22, null, i * 0.11)); },
    thump(hard) { tone(hard ? 70 : 95, 0.35, 'sine', 0.4, 40); },
    crash() {
      tone(160, 0.7, 'sawtooth', 0.3, 38);
      tone(90, 0.9, 'square', 0.22, 30, 0.05);
    },
    stallHorn() { tone(392, 0.16, 'square', 0.07); },
    click() { tone(660, 0.07, 'triangle', 0.14); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.22, null, i * 0.14)); },
  };
}
