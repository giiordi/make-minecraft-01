// Screenshot scenes behind ?shot=start|play|build|end: each one resets to the seed's world and then
// plays the real rules forward — the player falls, lands, walks, mines and builds — so the same URL
// always stages the same frame.
import { GLOW, GRASS, STEP, STONE, UPPER, WOOD } from './config.js';

function idle(player, world, seconds) {
  for (let t = 0; t < seconds; t += STEP) {
    player.update(STEP, { forward: false, back: false, left: false, right: false, jump: false, sprint: false }, world);
  }
}

function lookAt(player, target) {
  const dx = target.x - player.pos.x;
  const dz = target.z - player.pos.z;
  player.yaw = Math.atan2(-dx, -dz);
}

/** The lower island's surface height in a column, scanning only below the sky gap. */
function topAt(world, x, z) {
  for (let y = 30; y >= 0; y -= 1) if (world.isSolid(x, y, z)) return y;
  return 0;
}

/** The first solid block from y = 28 up, i.e. the inverted island's walkable underside. */
function undersideAt(world, x, z) {
  for (let y = 28; y < 64; y += 1) if (world.isSolid(x, y, z)) return y;
  return -1;
}

/**
 * Stand the player on the real underside of the inverted island, a few blocks short of a hanging crystal.
 * A drifting rock can share a column with a crystal, so a stand point only counts when its ceiling is the
 * island's own surface (within a block of the crystal's) and the whole body has open air under it.
 */
function stageInverted(game) {
  const player = game.player;
  const candidates = game.world.crystals
    .filter((c) => !c.up && c.alive)
    .sort((a, b) => b.y - a.y);
  for (const crystal of candidates) {
    const ix = UPPER.cx - crystal.x;
    const iz = UPPER.cz - crystal.z;
    const inward = Math.hypot(ix, iz) || 1;
    for (let back = 3.5; back <= 8; back += 1.5) {
      const px = crystal.x + 0.5 + (ix / inward) * back;
      const pz = crystal.z + 0.5 + (iz / inward) * back;
      const under = undersideAt(game.world, Math.floor(px), Math.floor(pz));
      if (under < 0 || Math.abs(under - (crystal.y + 1)) > 1) continue;
      if (!game.world.isSolid(Math.floor(px), under + 1, Math.floor(pz))) continue;
      const feet = under - 1.85;
      if (player.collides(game.world, px, feet, pz)) continue;
      player.gravity = 1;
      player.pos = { x: px, y: feet, z: pz };
      player.vel = { x: 0, y: 0, z: 0 };
      player.pitch = 0;
      lookAt(player, { x: crystal.x + 0.5, z: crystal.z + 0.5 });
      idle(player, game.world, 0.3);
      const eye = player.eyePosition();
      const dy = crystal.y + 0.5 - eye.y;
      const flat = Math.hypot(crystal.x + 0.5 - eye.x, crystal.z + 0.5 - eye.z) || 1;
      // A touch below the crystal: the ceiling keeps the top of the frame, the void and the far island the bottom.
      player.pitch = Math.atan2(dy, flat) - 0.22;
      return crystal;
    }
  }
  return undefined;
}

/** Hang a wooden catwalk from the inverted island and stand under it: building with gravity up. */
function stageDeck(game) {
  const { world } = game;
  const player = game.player;
  const crystal = world.crystals.find((c) => !c.up && c.alive) ?? world.crystals.find((c) => !c.up);
  const x0 = crystal ? crystal.x : 30;
  const z0 = crystal ? crystal.z : 30;
  const under = undersideAt(world, x0, z0);
  if (under < 0) return;
  const deck = under - 4;
  for (let dx = -6; dx <= 6; dx += 1) {
    for (let dz = -1; dz <= 1; dz += 1) game.paintBlock(x0 + dx, deck, z0 + dz, WOOD);
  }
  // Lanterns and steps hang from the far end, away from the camera.
  for (const [dx, dz] of [[5, -1], [5, 1], [6, 0]]) game.paintBlock(x0 + dx, deck - 1, z0 + dz, GLOW);
  for (let i = 0; i < 3; i += 1) game.paintBlock(x0 + 3 + i, deck - 1 - i, z0 + 1, STONE);
  for (let i = 0; i < 2; i += 1) game.paintBlock(x0 + 2 + i, deck - 1 - i, z0 - 1, GRASS);
  for (let dx = -6; dx <= 6; dx += 1) {
    game.paintBlock(x0 + dx, deck + 1, z0, WOOD);
  }
  game.paintBlock(x0 - 6, deck, z0 - 1, STONE);
  game.paintBlock(x0 - 6, deck, z0 + 1, STONE);

  player.gravity = 1;
  player.pos = { x: x0 - 4.5, y: deck - 1.85, z: z0 + 0.5 };
  player.vel = { x: 0, y: 0, z: 0 };
  player.yaw = -Math.PI / 2;
  player.pitch = -0.22;
  idle(player, world, 0.3);
  return crystal;
}

export function stageShot(name, game) {
  game.sound.muted = true;
  game.mode = name === 'start' ? 'title' : 'play';
  game.newRun();
  game.ui.setMode(game.mode);
  if (name === 'start') {
    game.time = 0;
    game.crystals = 0;
    game.ui.updateHud(game.hudState());
    return;
  }

  game.ui.setMode('play');
  game.ui.setSlot(3);

  if (name === 'play') {
    const hero = stageInverted(game);
    const others = game.world.crystals.filter((c) => c.alive && c !== hero).slice(0, 3);
    for (const crystal of others) game.collectCrystal(crystal.x, crystal.y, crystal.z);
    game.time = 96.4;
    game.maxAltitude = game.player.pos.y;
  } else if (name === 'build') {
    stageDeck(game);
    const lower = game.world.crystals.filter((c) => c.up && c.alive).slice(0, 1);
    for (const crystal of lower) game.collectCrystal(crystal.x, crystal.y, crystal.z);
    game.time = 132.8;
    game.maxAltitude = game.player.pos.y;
  } else {
    // end: finish the run with every crystal in hand, standing where the two faces meet.
    const top = topAt(game.world, 31, 29);
    game.player.gravity = -1;
    game.player.pos = { x: 31.5, y: top + 1, z: 29.5 };
    game.player.vel = { x: 0, y: 0, z: 0 };
    game.player.yaw = Math.PI;
    game.player.pitch = 0.34;
    game.time = 151.6;
    for (const crystal of game.world.crystals.slice()) {
      if (crystal.alive) game.collectCrystal(crystal.x, crystal.y, crystal.z);
    }
  }
  game.renderer.sync(game.world);
  game.ui.updateHud(game.hudState());
}
