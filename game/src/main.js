// Entry point. Two modes:
//  - play: the interactive game (Enter to kick off / rematch, fixed-step
//    simulation driven by requestAnimationFrame).
//  - shot (?shot=<name>&seed=<n>): freeze a canonical seeded match at a
//    named frame for the entry screenshots; exposes window.__shotState
//    and window.__SHOT_READY__ for the capture harness.
import { createAudio } from './audio.js';
import { STEP } from './config.js';
import { createInput } from './input.js';
import { createMatch, startMatch, stepMatch } from './match.js';
import { createRenderer } from './render.js';
import { describeShot, isShot, replayShot } from './shots.js';

const canvas = document.querySelector('#game');
const statusLine = document.querySelector('#status');
const renderer = createRenderer(canvas);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const fallbackSeed = isShot(shotName) ? 1 : crypto.getRandomValues(new Uint32Array(1))[0];
const seed = Number.isInteger(seedParam) ? seedParam : fallbackSeed;

function showShot(name) {
  window.__SHOT_READY__ = false;
  const state = replayShot(name, seed);
  const snapshot = describeShot(state);
  window.__shotState = snapshot;
  statusLine.textContent = `${snapshot.clock}, YOU ${snapshot.score[0]}, CPU ${snapshot.score[1]}`;
  const paint = () => renderer.draw(state);
  window.addEventListener('resize', paint);
  // Paint twice across two frames so fonts/layout have settled before
  // the harness reads __SHOT_READY__.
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
  let lastFrameAt = performance.now();
  let accumulator = 0;
  statusLine.textContent = 'Pocket Derby 5. Press Enter for kickoff.';

  function announce(events) {
    for (const event of events) {
      audio.play(event);
      if (event.type === 'goal') {
        statusLine.textContent = `${event.text}. YOU ${state.score[0]}, CPU ${state.score[1]}.`;
      } else if (event.text === 'Half time') {
        statusLine.textContent = 'Half time. Teams switch ends.';
      } else if (event.text === 'Full time') {
        statusLine.textContent = `Full time. YOU ${state.score[0]}, CPU ${state.score[1]}. Press Enter for a rematch.`;
      }
    }
  }

  function frame(now) {
    const elapsed = Math.min(0.15, (now - lastFrameAt) / 1000);
    lastFrameAt = now;
    if (input.takeConfirm() && (state.phase === 'title' || state.phase === 'fulltime')) {
      if (state.phase === 'fulltime') {
        currentSeed = (currentSeed + 1) >>> 0;   // a rematch is a new match, not a replay
      }
      state = createMatch(currentSeed);
      startMatch(state);
      announce(state.events);
      statusLine.textContent = 'Kickoff. You wear amber.';
      accumulator = 0;
    }
    const inPlay = state.phase !== 'title' && state.phase !== 'fulltime';
    if (inPlay && !document.hidden) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        announce(stepMatch(state, input.read()));
        accumulator -= STEP;
      }
    }
    renderer.draw(state);
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    lastFrameAt = performance.now();
    accumulator = 0;
  });
  requestAnimationFrame(frame);
}

if (isShot(shotName)) showShot(shotName);
else play();
