// Tiny WebAudio synth: a thump for kicks, a two-blast whistle, and a
// filtered-noise cheer with a rising two-note motif for goals. The
// context is created lazily inside unlock() (called from the first key
// press, a user gesture) and guarded so browsers without WebAudio simply
// stay silent instead of breaking input.
export function createAudio() {
  let context = null;
  let noiseBuffer = null;

  function unlock() {
    if (!context) {
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        context = new AudioCtor();
      } catch {
        return;
      }
      // Two seconds of smoothed brown-ish noise, reused for the cheer.
      noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      let previous = 0;
      for (let i = 0; i < samples.length; i++) {
        previous = (previous + (Math.random() * 2 - 1) * 0.085) / 1.065;
        samples[i] = previous * 2.5;
      }
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function playTone(at, length, fromHz, toHz, volume, type = 'sine') {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(fromHz, at);
    oscillator.frequency.exponentialRampToValueAtTime(toHz, at + length);
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + 0.013);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(envelope);
    envelope.connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + length);
  }

  function playCheer(at) {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(940, at);
    band.frequency.exponentialRampToValueAtTime(540, at + 1.45);
    band.Q.value = 0.68;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.001, at);
    envelope.gain.linearRampToValueAtTime(0.46, at + 0.18);
    envelope.gain.exponentialRampToValueAtTime(0.001, at + 1.62);
    source.connect(band);
    band.connect(envelope);
    envelope.connect(context.destination);
    source.start(at);
    source.stop(at + 1.64);
  }

  function play(event) {
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    if (event.type === 'kick') {
      playTone(now, 0.16, 145 + event.power * 32, 43, 0.17 + event.power * 0.12);
    } else if (event.type === 'whistle') {
      playTone(now, 0.20, 1700, 2150, 0.048, 'triangle');
      playTone(now + 0.24, 0.12, 2200, 1790, 0.045, 'triangle');
    } else if (event.type === 'goal') {
      playCheer(now);
      playTone(now, 0.26, 294, 346, 0.075, 'triangle');
      playTone(now + 0.15, 0.42, 392, 458, 0.08, 'triangle');
    }
  }

  return { unlock, play };
}
