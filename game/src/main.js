// Boot and the rules of Updrift: one fixed-step loop, the six-crystal goal, mining and building with
// the hotbar, the gravity flip, the void that ends a run, and the title/play/won/lost screens.
// ?seed=N fixes the world; ?shot=start|play|build|end stages a scene and sets window.__shotReady.
import {
  AIR, BLOCKS, CRYSTAL, CRYSTALS_TOTAL, HOTBAR, LOOK_SENSITIVITY, PITCH_LIMIT, PLAYER,
  STEP, VOID_HIGH, VOID_LOW, WORLD_X, WORLD_Y, WORLD_Z,
} from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Renderer } from './render.js';
import { createInput } from './input.js';
import { Sound } from './audio.js';
import { createUI } from './ui.js';
import { stageShot } from './shots.js';

const BEST_KEY = 'updrift.best';
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const shot = params.get('shot');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.seed = seed;
    this.best = readBest();
    this.world = new World(seed);
    this.player = new Player();
    this.player.reset(this.world.spawn);
    this.renderer = new Renderer(canvas);
    this.renderer.attach(this.world);
    this.renderer.setCrystals(this.world.crystals);
    this.sound = new Sound();
    this.mode = 'title';
    this.slot = 0;
    this.crystals = 0;
    this.time = 0;
    this.maxAltitude = this.player.pos.y;
    this.target = null;
    this.hudClock = 0;
    this.ui = createUI({
      onStart: () => this.start(),
      onAgain: () => this.start(),
      onFlip: () => this.flipGravity(),
    });
    this.ui.setSeed(seed);
    this.ui.setBest(this.best);
    this.ui.setMode('title');
    this.ui.setSlot(this.slot);
    this.input = createInput(canvas);
    this.input.setLockListener((locked) => {
      this.ui.setLockHint(!locked && this.mode === 'play');
    });
  }

  hudState() {
    return {
      crystals: this.crystals,
      time: this.time,
      altitude: this.player.pos.y,
      gravity: this.player.gravity,
      maxAltitude: this.maxAltitude,
    };
  }

  start() {
    this.sound.ensure();
    this.mode = 'play';
    this.newRun();
    this.ui.setMode('play');
    this.ui.setSlot(this.slot);
    this.ui.toast(`Find ${CRYSTALS_TOTAL} sky crystals — 3 below, 3 above`, 3);
    this.input.lock();
  }

  newRun() {
    this.world = new World(this.seed);
    this.renderer.attach(this.world);
    this.renderer.setCrystals(this.world.crystals);
    this.player.reset(this.world.spawn);
    this.crystals = 0;
    this.time = 0;
    this.maxAltitude = this.player.pos.y;
    this.target = null;
    this.ui.updateHud(this.hudState());
    this.ui.setMode(this.mode === 'title' ? 'title' : 'play');
  }

  restart() {
    this.mode = 'play';
    this.newRun();
    this.ui.setMode('play');
    this.ui.toast('New drift, same seed — the sky rebuilt', 2.2);
    this.input.lock();
  }

  flipGravity() {
    if (this.mode !== 'play') return;
    this.player.flip();
    this.sound.flip();
    const up = this.player.gravity > 0;
    this.ui.toast(up ? 'Gravity up — fall to the inverted island' : 'Gravity down — fall back to the warm island', 2);
    this.ui.updateHud(this.hudState());
    this.renderer.flipKick(up ? 1 : -1);
    this.renderer.burst(this.player.pos.x, this.player.pos.y + 0.9, this.player.pos.z, 0x8ff8ff, 26, 0.9);
  }

  /** Break whatever block the crosshair is on, and collect it if it is a sky crystal. */
  breakTarget(target) {
    if (!target) return;
    const id = this.world.get(target.x, target.y, target.z);
    const wasCrystal = id === CRYSTAL;
    if (!this.world.set(target.x, target.y, target.z, AIR)) return;
    const colour = wasCrystal ? 0x8ff8ff : BLOCKS[id].top;
    this.renderer.burst(target.x + 0.5, target.y + 0.5, target.z + 0.5, colour, 14, 0.7);
    this.sound.breakBlock();
    if (wasCrystal) this.collectCrystal(target.x, target.y, target.z);
  }

  /** A quiet block edit for the staged screenshot scenes: no sound, no rules, just the world. */
  paintBlock(x, y, z, id) {
    this.world.set(x, y, z, id);
  }

  collectCrystal(x, y, z) {
    const crystal = this.world.crystals.find((c) => c.alive && c.x === x && c.y === y && c.z === z);
    if (!crystal) return;
    crystal.alive = false;
    this.crystals += 1;
    this.renderer.setCrystals(this.world.crystals);
    this.renderer.burst(x + 0.5, y + 0.5, z + 0.5, 0x8ff8ff, 30, 0.6);
    this.sound.pickup();
    this.ui.updateHud(this.hudState());
    if (this.crystals >= CRYSTALS_TOTAL) {
      this.finish(true);
    } else {
      this.ui.toast(`Sky crystal ${this.crystals} of ${CRYSTALS_TOTAL}`, 2);
    }
  }

  placeTarget(target) {
    if (!target) return;
    const x = target.x + target.nx;
    const y = target.y + target.ny;
    const z = target.z + target.nz;
    if (x < 0 || z < 0 || y < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return;
    if (this.world.isSolid(x, y, z)) return;
    if (this.playerCollidesWith(x, y, z)) return;
    const id = HOTBAR[this.slot];
    if (!this.world.set(x, y, z, id)) return;
    this.renderer.burst(x + 0.5, y + 0.5, z + 0.5, BLOCKS[id].top, 9, 0.5);
    this.sound.placeBlock();
  }

  playerCollidesWith(x, y, z) {
    const p = this.player.pos;
    const half = PLAYER.halfWidth;
    return (
      x + 1 > p.x - half && x < p.x + half
      && y + 1 > p.y && y < p.y + PLAYER.height
      && z + 1 > p.z - half && z < p.z + half
    );
  }

  finish(won) {
    // A frame can both collect the last crystal and drift past the void; the goal it reached wins.
    if (this.mode === 'won' || this.mode === 'lost') return;
    this.mode = won ? 'won' : 'lost';
    this.ui.showEnd(won, this.hudState());
    this.ui.setMode(this.mode);
    this.input.unlock();
    if (won) {
      this.sound.win();
      if (this.best === 0 || this.time < this.best) {
        this.best = Math.floor(this.time * 10) / 10;
        try {
          window.localStorage.setItem(BEST_KEY, String(this.best));
        } catch {
          // Storage may be unavailable; the best time then lasts this visit only.
        }
        this.ui.setBest(this.best);
      }
    } else {
      this.sound.lose();
    }
  }

  tick(dt) {
    if (this.mode !== 'play') return;
    this.time += dt;
    const pressed = this.input.takePressed();
    const look = this.input.takeLook();
    this.player.yaw -= look.dx * LOOK_SENSITIVITY;
    this.player.pitch -= look.dy * LOOK_SENSITIVITY;
    this.player.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.player.pitch));

    if (pressed.has('KeyG')) this.flipGravity();
    if (pressed.has('KeyR')) {
      this.restart();
      return;
    }
    for (let i = 0; i < HOTBAR.length; i += 1) {
      if (pressed.has(`Digit${i + 1}`)) {
        this.slot = i;
        this.ui.setSlot(i);
      }
    }
    const wheel = this.input.takeWheel();
    if (wheel !== 0) {
      this.slot = (this.slot + (wheel > 0 ? 1 : -1) + HOTBAR.length) % HOTBAR.length;
      this.ui.setSlot(this.slot);
    }

    const eye = this.player.eyePosition();
    const forward = this.player.forward();
    this.target = this.world.raycast(eye, forward, PLAYER.reach);

    const clicks = this.input.takeClicks();
    if (clicks.break > 0) this.breakTarget(this.target);
    if (clicks.place > 0 || pressed.has('KeyF')) this.placeTarget(this.target);

    this.player.update(dt, this.input.command(), this.world);
    this.renderer.sync(this.world);
    this.maxAltitude = Math.max(this.maxAltitude, this.player.pos.y);
    if (this.player.pos.y < VOID_LOW || this.player.pos.y > VOID_HIGH) this.finish(false);
    this.hudClock += dt;
    if (this.hudClock > 0.1) {
      this.hudClock = 0;
      this.ui.updateHud(this.hudState());
    }
  }

  render(dt) {
    this.renderer.render({ player: this.player, mode: this.mode, target: this.mode === 'play' ? this.target : null, time: this.time }, dt);
  }
}

const canvas = document.getElementById('view');
const game = new Game(canvas);

window.addEventListener('resize', () => game.renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.input.locked) game.input.unlock();
});

if (shot) {
  stageShot(shot, game);
  let painted = 0;
  const paint = () => {
    game.renderer.sync(game.world);
    game.render(1 / 60);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (game.mode === 'play') {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && guard < 8) {
        game.tick(STEP);
        accumulator -= STEP;
        guard += 1;
      }
      if (guard >= 8) accumulator = 0;
    } else {
      accumulator = 0;
      const pressed = game.input.takePressed();
      if (pressed.has('KeyR') && (game.mode === 'won' || game.mode === 'lost')) game.start();
    }
    game.render(dt);
  };
  requestAnimationFrame(frame);
}

window.updrift = game;
