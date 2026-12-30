/**
 * Render every hero's Ultimate cutscene to an MP4 in public/cutscenes.
 *
 * The game's 3D cutscene is driven by real time (performance.now / rAF), so
 * this script opens the app in headless Chrome with a virtual clock, captures
 * each frame with CDP `Page.captureScreenshot`, offline-renders the ultimate
 * audio (skill SFX + procedural music), and encodes H.264/AAC with ffmpeg.
 *
 * Usage:
 *   npm run cutscenes                    # render all eight heroes
 *   npm run cutscenes -- storm,thor      # render selected heroes (comma separated)
 *
 * Env overrides: APP_URL (default http://localhost:5173/), CDP_PORT (9226),
 * CHROME_PATH, OUT_DIR (default public/cutscenes).
 *
 * Requirements: ffmpeg on PATH, Google Chrome, and a running dev server
 * (`npm run dev -- --port 5173 --strictPort`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const APP_URL = process.env.APP_URL ?? 'http://localhost:5173/';
const CDP_PORT = Number(process.env.CDP_PORT ?? 9226);
const OUT_DIR = path.resolve(process.env.OUT_DIR ?? 'public/cutscenes');
const ONLY = (process.env.HEROES ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const WORK_DIR = '/tmp/ludo-cutscene-render';
const FPS = 30;
const SUBSTEPS = 2; // two 60 Hz virtual frames per captured frame
const WIDTH = 1280;
const HEIGHT = 720;
const TAIL_FRAMES = 10;
const MAX_FRAMES = FPS * 9;

const HEROES = [
  'doom',
  'scarlet',
  'thor',
  'sentry',
  'strange',
  'blackpanther',
  'ghostrider',
  'storm',
];

const HERO_NAMES = {
  doom: 'Doctor Doom',
  scarlet: 'Scarlet Witch',
  thor: 'Thor',
  sentry: 'The Sentry',
  strange: 'Doctor Strange',
  blackpanther: 'Black Panther',
  ghostrider: 'Ghost Rider',
  storm: 'Storm',
};

/** Rival roster that guarantees a legal target for every Ultimate. */
function rosterFor(hero) {
  const rivals = ['doom', 'scarlet', 'sentry'].filter((id) => id !== hero);
  const roster = [hero, ...rivals];
  if (roster.length < 4) {
    const extra = ['thor', 'ghostrider', 'storm', 'strange', 'blackpanther'].find(
      (id) => !roster.includes(id),
    );
    roster.push(extra);
  }
  return roster;
}

const PRELOAD = `
(() => {
  const vt = (window.__vt = { now: 5000, nextId: 1, queue: new Map(), errors: [] });
  try { performance.now = () => vt.now; } catch (e) { vt.errors.push('perf ' + e); }
  window.requestAnimationFrame = (cb) => {
    const id = vt.nextId++;
    vt.queue.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => { vt.queue.delete(id); };
  // Keep framer-motion on its JS animation path so virtual time drives the DOM.
  try { delete Element.prototype.animate; } catch (e) { vt.errors.push('animate ' + e); }
  window.__step = (ms) => {
    vt.now += ms;
    const entries = [...vt.queue.entries()];
    vt.queue.clear();
    for (const [, cb] of entries) {
      try { cb(vt.now); } catch (e) { vt.errors.push(String((e && e.stack) || e)); }
    }
    return vt.queue.size;
  };
})();
`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function killChrome() {
  try {
    execFileSync('pkill', ['-f', `remote-debugging-port=${CDP_PORT}`], {
      stdio: 'ignore',
    });
  } catch {
    // nothing running
  }
}

async function launchChrome() {
  killChrome();
  await sleep(600);
  const profile = path.join(WORK_DIR, `profile-${Date.now()}`);
  fs.rmSync(profile, { recursive: true, force: true });
  const logPath = path.join(WORK_DIR, 'chrome.log');
  const logFd = fs.openSync(logPath, 'w');
  const child = spawn(
    CHROME,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      `--window-size=${WIDTH},${HEIGHT}`,
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      'about:blank',
    ],
    { detached: true, stdio: ['ignore', logFd, logFd] },
  );
  child.unref();

  const start = Date.now();
  while (Date.now() - start < 20000) {
    try {
      const response = await fetch(`http://localhost:${CDP_PORT}/json`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === 'page');
      if (page) return page;
    } catch {
      // not up yet
    }
    await sleep(200);
  }
  throw new Error('Chrome did not expose a page target in time');
}

async function main() {
  if (ONLY.length > 0) {
    const unknown = ONLY.filter((id) => !HEROES.includes(id));
    if (unknown.length > 0) throw new Error(`Unknown hero: ${unknown.join(', ')}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
  fs.mkdirSync(WORK_DIR, { recursive: true });

  const page = await launchChrome();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const logs = [];
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
    if (message.method === 'Runtime.exceptionThrown') {
      logs.push(
        'EXC: ' +
          (
            message.params.exceptionDetails.exception?.description ||
            JSON.stringify(message.params.exceptionDetails)
          ).slice(0, 500),
      );
    }
    if (
      message.method === 'Runtime.consoleAPICalled' &&
      message.params.type === 'error'
    ) {
      logs.push(
        'ERR: ' +
          message.params.args
            .map((arg) => arg.value ?? arg.description)
            .join(' ')
            .slice(0, 400),
      );
    }
  };
  await new Promise((resolve) => (ws.onopen = resolve));
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const ev = async (expression) => {
    const response = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (response.result?.exceptionDetails) {
      const detail = response.result.exceptionDetails;
      throw new Error(
        'Page eval failed: ' +
          (detail.exception?.description || JSON.stringify(detail)).slice(0, 900),
      );
    }
    return response.result?.result?.value;
  };
  const waitFor = async (predicate, label, timeoutMs = 25000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (await ev(`Boolean(${predicate})`)) return;
      await sleep(120);
    }
    throw new Error(`Timed out waiting for ${label}`);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PRELOAD });
  await send('Page.navigate', { url: APP_URL });

  await waitFor(`document.querySelector('canvas')`, 'the WebGL canvas');
  await waitFor(
    `performance.getEntriesByType('resource').some((entry) => entry.name.includes('/src/stores/gameStore.ts'))`,
    'the game store module',
  );
  await sleep(600);

  const boot = await ev(`(async () => {
    const urls = performance.getEntriesByType('resource').map((entry) => entry.name);
    const pick = (suffix, fallback) => urls.find((url) => url.includes(suffix)) || fallback;
    const gs = await import(pick('/src/stores/gameStore.ts', '/src/stores/gameStore.ts'));
    const ui = await import(pick('/src/stores/uiStore.ts', '/src/stores/uiStore.ts'));
    const settings = await import(pick('/src/stores/settingsStore.ts', '/src/stores/settingsStore.ts'));
    const selectors = await import(pick('/src/game/engine/selectors.ts', '/src/game/engine/selectors.ts'));
    const skills = await import(pick('/src/game/skills/config.ts', '/src/game/skills/config.ts'));
    const sfx = await import(pick('/src/audio/sfx.ts', '/src/audio/sfx.ts'));
    const music = await import(pick('/src/audio/music.ts', '/src/audio/music.ts'));
    window.__mods = { gs, ui, settings, selectors, skills, sfx, music };
    settings.useSettingsStore.getState().setQuality('high');
    settings.useSettingsStore.getState().setMusicMuted(true);
    settings.useSettingsStore.getState().setSfxMuted(true);

    const splash = document.getElementById('splash');
    if (splash) splash.remove();

    // Offline-render the ultimate audio: skill SFX (playUltimate) + music bed.
    window.__renderAudio = async (factionId, seconds) => {
      const sampleRate = 44100;
      const length = Math.ceil(sampleRate * seconds);
      const ctx = new OfflineAudioContext(2, length, sampleRate);
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.35;
      musicGain.connect(ctx.destination);
      const sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.7;
      sfxGain.connect(ctx.destination);
      sfx.playSkillSound(ctx, sfxGain, factionId);
      sfx.playExtraTurn(ctx, sfxGain);
      const bed = new music.ProceduralMusic(ctx, musicGain);
      bed.start();
      bed.stop();
      const buffer = await ctx.startRendering();
      const frames = buffer.length;
      const channels = 2;
      const blockAlign = channels * 2;
      const dataSize = frames * blockAlign;
      const view = new DataView(new ArrayBuffer(44 + dataSize));
      const writeStr = (offset, text) => {
        for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, channels, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * blockAlign, true);
      view.setUint16(32, blockAlign, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, dataSize, true);
      const left = buffer.getChannelData(0);
      const right = buffer.getChannelData(1);
      let offset = 44;
      for (let i = 0; i < frames; i += 1) {
        const l = Math.max(-1, Math.min(1, left[i]));
        const r = Math.max(-1, Math.min(1, right[i]));
        view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
        offset += 2;
        view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
        offset += 2;
      }
      const bytes = new Uint8Array(view.buffer);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    };
    return 'ready';
  })()`);
  if (boot !== 'ready') throw new Error('Boot failed');

  const selected = HEROES.filter((hero) => ONLY.length === 0 || ONLY.includes(hero));
  const results = [];

  for (const faction of selected) {
    const roster = rosterFor(faction);
    console.log(`\n=== ${faction} ===`);

    await ev(`(() => {
      const { gs, ui } = window.__mods;
      gs.cancelPresentation();
      const roster = ${JSON.stringify(roster)};
      const names = ${JSON.stringify(roster.map((id) => HERO_NAMES[id] ?? id))};
      gs.useGameStore.getState().initMatch(roster, roster.map((id, index) => ({ name: names[index], participantType: 'human' })));
      const match = JSON.parse(JSON.stringify(gs.useGameStore.getState().displayedState));
      match.activeIndex = 0;
      match.phase = 'roll';
      match.turnNumber = 5;
      match.pendingSkill = null;
      match.pendingDice = null;
      match.dice = null;
      match.diceBase = null;
      match.diceType = null;
      match.diceBonus = null;
      match.lastRoll = null;
      match.rollHidden = false;
      match.statusEffects = [];
      match.nextStatusId = 1;
      match.skillRollCache = {};
      match.winnerSeat = null;
      match.rankings = [];
      const progress = [12, 26, 40, -1];
      for (const seat of match.order) {
        const player = match.players[seat];
        player.gauge = 3;
        player.tokens.forEach((token, index) => { token.progress = progress[index]; });
      }
      // Thor's Ultimate rolls a D4 for how many tokens it may target.
      if (match.players[0].factionId === 'thor') {
        match.skillRollCache['thor-thou-shalt-not-pass:0:5:0'] = 4;
      }
      gs.useGameStore.setState({
        displayedState: match,
        pendingState: null,
        locked: false,
        selectedTokenId: null,
        tokenChooserIds: null,
        skillSelections: { tokenIds: [], seats: [] },
        overrides: {},
        toast: null,
        activeStep: null,
        cutscene: null,
        notifications: [],
        showResults: false,
      });
      ui.useUiStore.getState().setScreen('game');
      ui.useUiStore.getState().setCameraMode('3d');
      return 1;
    })()`);

    // Let React mount the HUD and the 3D scene, then settle the camera.
    await sleep(350);
    await ev(`(() => {
      for (let i = 0; i < 110; i += 1) window.__step(1000 / 60);
      return 1;
    })()`);
    await sleep(120);

    const began = await ev(`(() => {
      const { gs } = window.__mods;
      gs.useGameStore.getState().beginSkill('ultimate');
      for (let i = 0; i < 180; i += 1) {
        const snapshot = gs.useGameStore.getState();
        if (snapshot.displayedState.phase === 'skillTarget' && !snapshot.locked) break;
        window.__step(1000 / 60);
      }
      const snapshot = gs.useGameStore.getState();
      return JSON.stringify({ phase: snapshot.displayedState.phase, pending: snapshot.displayedState.pendingSkill?.targetType });
    })()`);
    console.log('begin:', began);

    const picked = await ev(`(() => {
      const { gs, selectors } = window.__mods;
      const snapshot = gs.useGameStore.getState();
      const match = snapshot.displayedState;
      const pending = match.pendingSkill;
      if (!pending) return JSON.stringify({ error: 'no pending skill' });
      let tokens = [];
      let seats = [];
      if (pending.targetType === 'enemyPlayer') {
        seats = selectors.getSkillTargetSeatIds(match).slice(0, pending.maxTargets);
        for (const seat of seats) gs.useGameStore.getState().toggleSkillSeatTarget(seat);
      } else {
        const ids = selectors.getSkillTargetTokenIds(match);
        if (pending.targetType === 'ownAndEnemyTokens') {
          const own = ids.find((tokenId) => tokenId.startsWith('s0-'));
          const enemy = ids.find((tokenId) => !tokenId.startsWith('s0-'));
          tokens = [own, enemy].filter(Boolean);
        } else {
          const wanted = Math.min(pending.maxTargets, ids.length);
          tokens = ids.slice(0, Math.max(pending.minTargets, wanted));
        }
        for (const tokenId of tokens) gs.useGameStore.getState().toggleSkillTokenTarget(tokenId);
      }
      const after = gs.useGameStore.getState();
      return JSON.stringify({ tokens, seats, selection: after.skillSelections });
    })()`);
    console.log('targets:', picked);

    const started = await ev(`(() => {
      const { gs } = window.__mods;
      gs.useGameStore.getState().confirmSkill();
      const snapshot = gs.useGameStore.getState();
      return JSON.stringify({
        cutscene: snapshot.cutscene
          ? { faction: snapshot.cutscene.factionId, phase: snapshot.cutscene.phase, name: snapshot.cutscene.name }
          : null,
        locked: snapshot.locked,
        step: snapshot.activeStep?.step?.kind ?? null,
        toast: snapshot.toast,
      });
    })()`);
    console.log('confirm:', started);
    if (!started.includes('"cutscene":{')) {
      throw new Error('Cutscene did not start: ' + started);
    }

    await waitFor(
      `document.querySelector('[role="dialog"][aria-label^="Ultimate cutscene"]')`,
      'the cutscene overlay',
      8000,
    );

    const frameDir = path.join(WORK_DIR, faction);
    fs.rmSync(frameDir, { recursive: true, force: true });
    fs.mkdirSync(frameDir, { recursive: true });

    const subDelta = 1000 / (FPS * SUBSTEPS);
    const captureStart = Date.now();
    let frame = 0;
    let tailLeft = -1;
    let lastPhase = 'cast';
    while (frame < MAX_FRAMES) {
      const stateJson = await ev(`(() => {
        for (let i = 0; i < ${SUBSTEPS}; i += 1) window.__step(${subDelta});
        const snapshot = window.__mods.gs.useGameStore.getState();
        return JSON.stringify({ phase: snapshot.cutscene ? snapshot.cutscene.phase : null, queued: window.__vt.queue.size });
      })()`);
      const stateInfo = JSON.parse(stateJson);
      if (stateInfo.phase) lastPhase = stateInfo.phase;
      if (!stateInfo.phase && tailLeft < 0) tailLeft = TAIL_FRAMES;

      const shot = await send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 94,
        fromSurface: true,
      });
      const data = shot.result?.data;
      if (!data) throw new Error('Empty screenshot at frame ' + frame);
      fs.writeFileSync(
        path.join(frameDir, `frame-${String(frame).padStart(4, '0')}.jpg`),
        Buffer.from(data, 'base64'),
      );
      if (frame % 30 === 0) console.log(`  frame ${frame}`, stateJson);
      frame += 1;
      if (tailLeft >= 0) {
        tailLeft -= 1;
        if (tailLeft <= 0) break;
      }
    }
    const actualFrames = frame;
    if (actualFrames >= MAX_FRAMES) {
      console.log(`  WARN: hit ${MAX_FRAMES} frames; last phase ${lastPhase}`);
    }
    console.log(
      `  captured ${actualFrames} frames in ${((Date.now() - captureStart) / 1000).toFixed(1)}s (last phase ${lastPhase})`,
    );

    const durationSec = actualFrames / FPS;
    const audioBase64 = await ev(
      `window.__renderAudio(${JSON.stringify(faction)}, ${durationSec})`,
    );
    const wavPath = path.join(WORK_DIR, `${faction}.wav`);
    fs.writeFileSync(wavPath, Buffer.from(audioBase64, 'base64'));

    const outPath = path.join(OUT_DIR, `${faction}-ultimate.mp4`);
    const fadeStart = Math.max(0, durationSec - 0.4).toFixed(2);
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        String(FPS),
        '-i',
        path.join(frameDir, 'frame-%04d.jpg'),
        '-i',
        wavPath,
        '-vf',
        `fade=t=in:st=0:d=0.2,fade=t=out:st=${fadeStart}:d=0.4`,
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '19',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-movflags',
        '+faststart',
        '-shortest',
        outPath,
      ],
      { stdio: 'inherit' },
    );
    const stat = fs.statSync(outPath);
    console.log(`  wrote ${outPath} (${(stat.size / 1024).toFixed(0)} KB)`);
    results.push({ faction, file: outPath, bytes: stat.size, frames: actualFrames });
    fs.rmSync(frameDir, { recursive: true, force: true });
  }

  console.log('\n=== summary ===');
  for (const result of results) {
    console.log(
      `${result.faction}: ${result.file} (${(result.bytes / 1024).toFixed(0)} KB, ${result.frames} frames)`,
    );
  }
  if (logs.length > 0) {
    console.log('\npage errors:');
    for (const line of logs.slice(0, 20)) console.log(line);
  }
  ws.close();
  killChrome();
}

main().catch((error) => {
  console.error(error);
  try {
    killChrome();
  } catch {
    // ignore
  }
  process.exitCode = 1;
});
