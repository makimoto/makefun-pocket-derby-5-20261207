import { createAudio } from './audio.js';
import { STEP } from './config.js';
import { createInput } from './input.js';
import { createMatch, startMatch, stepMatch } from './match.js';
import { createRenderer } from './render.js';
import { describeShot, isShot, replayShot } from './shots.js';

const canvas = document.querySelector('#game');
const status = document.querySelector('#status');
const renderer = createRenderer(canvas);
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const requestedSeed = Number.parseInt(params.get('seed') ?? '', 10);
const defaultSeed = isShot(shot) ? 1 : crypto.getRandomValues(new Uint32Array(1))[0];
const seed = Number.isInteger(requestedSeed) ? requestedSeed : defaultSeed;

function showShot(name) {
  window.__SHOT_READY__ = false;
  const state = replayShot(name, seed);
  const snapshot = describeShot(state);
  window.__shotState = snapshot;
  status.textContent = `${snapshot.clock}, YOU ${snapshot.score[0]}, CPU ${snapshot.score[1]}`;
  const paint = () => renderer.draw(state);
  window.addEventListener('resize', paint);
  requestAnimationFrame(() => {
    paint();
    requestAnimationFrame(() => {
      paint();
      window.__SHOT_READY__ = true;
      window.__shotReady = true;
    });
  });
}

function play() {
  const audio = createAudio();
  const input = createInput(() => audio.unlock());
  let currentSeed = seed;
  let state = createMatch(currentSeed);
  let previous = performance.now();
  let buffer = 0;
  status.textContent = 'Pocket Derby 5. Press Enter for kickoff.';

  function dispatch(events) {
    for (const event of events) {
      audio.play(event);
      if (event.type === 'goal') status.textContent = `${event.text}. YOU ${state.score[0]}, CPU ${state.score[1]}.`;
      if (event.text === 'Half time') status.textContent = 'Half time. Teams switch ends.';
      if (event.text === 'Full time') {
        status.textContent = `Full time. YOU ${state.score[0]}, CPU ${state.score[1]}. Press Enter for a rematch.`;
      }
    }
  }

  function frame(now) {
    const elapsed = Math.min(0.15, (now - previous) / 1000);
    previous = now;
    if (input.takeConfirm() && (state.phase === 'title' || state.phase === 'fulltime')) {
      if (state.phase === 'fulltime') currentSeed = (currentSeed + 1) >>> 0; // a rematch is a new match, not a replay
      state = createMatch(currentSeed);
      startMatch(state);
      dispatch(state.events);
      status.textContent = 'Kickoff. You wear amber.';
      buffer = 0;
    }
    if (state.phase !== 'title' && state.phase !== 'fulltime' && !document.hidden) {
      buffer += elapsed;
      while (buffer >= STEP) {
        dispatch(stepMatch(state, input.read()));
        buffer -= STEP;
      }
    }
    renderer.draw(state);
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    previous = performance.now();
    buffer = 0;
  });
  requestAnimationFrame(frame);
}

if (isShot(shot)) showShot(shot);
else play();
