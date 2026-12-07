export function createAudio() {
  let audio;
  let noise;

  function unlock() {
    if (!audio) {
      try {
        audio = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        return; // No audio available: play() stays a no-op, input is unaffected.
      }
      noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const channel = noise.getChannelData(0);
      let previous = 0;
      for (let index = 0; index < channel.length; index++) {
        previous = (previous + (Math.random() * 2 - 1) * 0.085) / 1.065;
        channel[index] = previous * 2.5;
      }
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  }

  function tone(time, length, start, end, volume, type = 'sine') {
    const wave = audio.createOscillator();
    const envelope = audio.createGain();
    wave.type = type;
    wave.frequency.setValueAtTime(start, time);
    wave.frequency.exponentialRampToValueAtTime(end, time + length);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + 0.013);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + length);
    wave.connect(envelope).connect(audio.destination);
    wave.start(time);
    wave.stop(time + length);
  }

  function cheer(time) {
    const source = audio.createBufferSource();
    const presence = audio.createBiquadFilter();
    const envelope = audio.createGain();
    source.buffer = noise;
    presence.type = 'bandpass';
    presence.frequency.setValueAtTime(940, time);
    presence.frequency.exponentialRampToValueAtTime(540, time + 1.45);
    presence.Q.value = 0.68;
    envelope.gain.setValueAtTime(0.001, time);
    envelope.gain.linearRampToValueAtTime(0.46, time + 0.18);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + 1.62);
    source.connect(presence).connect(envelope).connect(audio.destination);
    source.start(time);
    source.stop(time + 1.64);
  }

  return {
    unlock,
    play(event) {
      if (!audio || audio.state !== 'running') return;
      const time = audio.currentTime;
      if (event.type === 'kick') {
        tone(time, 0.16, 145 + event.power * 32, 43, 0.17 + event.power * 0.12);
      } else if (event.type === 'whistle') {
        tone(time, 0.20, 1700, 2150, 0.048, 'triangle');
        tone(time + 0.24, 0.12, 2200, 1790, 0.045, 'triangle');
      } else if (event.type === 'goal') {
        cheer(time);
        tone(time, 0.26, 294, 346, 0.075, 'triangle');
        tone(time + 0.15, 0.42, 392, 458, 0.08, 'triangle');
      }
    },
  };
}
