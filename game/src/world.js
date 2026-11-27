// The voxel world: one shared 64 x 64 x 64 grid holding both faces of Updrift — the lower island
// you start on and the inverted island hanging above it — plus floating rocks, trees and the six
// sky crystals. Every edit marks the affected chunk so the renderer can rebuild just that mesh.
import {
  AIR, CRYSTAL, CRYSTALS_TOTAL, DIRT, GLOW, GRASS, LEAVES, LOWER, SAND, STONE, UPPER, WOOD,
  WORLD_X, WORLD_Y, WORLD_Z, CHUNK,
} from './config.js';
import { fbm2, hash2, makeRandom, noise2 } from './rng.js';

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.data = new Uint8Array(WORLD_X * WORLD_Z * WORLD_Y);
    this.crystals = [];
    this.spawn = { x: LOWER.cx, y: 20, z: LOWER.cz };
    this.dirty = new Set();
    this.generate();
  }

  index(x, y, z) {
    return x + WORLD_X * (z + WORLD_Z * y);
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < WORLD_X && y < WORLD_Y && z < WORLD_Z;
  }

  get(x, y, z) {
    return this.inside(x, y, z) ? this.data[this.index(x, y, z)] : AIR;
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  /** Write a block and mark its chunk (and the chunks sharing that face) for a mesh rebuild. */
  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    const i = this.index(x, y, z);
    if (this.data[i] === id) return false;
    this.data[i] = id;
    this.markDirty(x, z);
    if (x % CHUNK === 0) this.markChunk(x / CHUNK - 1, Math.floor(z / CHUNK));
    if (x % CHUNK === CHUNK - 1) this.markChunk(x / CHUNK + 1, Math.floor(z / CHUNK));
    if (z % CHUNK === 0) this.markChunk(Math.floor(x / CHUNK), z / CHUNK - 1);
    if (z % CHUNK === CHUNK - 1) this.markChunk(Math.floor(x / CHUNK), z / CHUNK + 1);
    return true;
  }

  markChunk(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= WORLD_X / CHUNK || cz >= WORLD_Z / CHUNK) return;
    this.dirty.add(cx + ',' + cz);
  }

  markDirty(x, z) {
    this.markChunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK));
  }

  /** The highest solid block in a column, or -1 when the column is empty. */
  heightAt(x, z) {
    for (let y = WORLD_Y - 1; y >= 0; y -= 1) if (this.isSolid(x, y, z)) return y;
    return -1;
  }

  /** The lowest solid block in a column, or -1 when the column is empty. */
  bottomAt(x, z) {
    for (let y = 0; y < WORLD_Y; y += 1) if (this.isSolid(x, y, z)) return y;
    return -1;
  }

  generate() {
    this.data.fill(AIR);
    this.dirty.clear();
    for (let cx = 0; cx < WORLD_X / CHUNK; cx += 1) for (let cz = 0; cz < WORLD_Z / CHUNK; cz += 1) this.markChunk(cx, cz);

    const lowerTop = new Int16Array(WORLD_X * WORLD_Z).fill(-1);
    const upperUnder = new Int16Array(WORLD_X * WORLD_Z).fill(-1);
    for (let x = 0; x < WORLD_X; x += 1) {
      for (let z = 0; z < WORLD_Z; z += 1) {
        this.carveLowerIsland(x, z, lowerTop);
        this.carveUpperIsland(x, z, upperUnder);
      }
    }

    const random = makeRandom(this.seed ^ 0x51ed270b);
    const crystalSpots = this.pickCrystalSpots(lowerTop, upperUnder, random);
    this.plantTrees(lowerTop, true, crystalSpots, random);
    this.plantTrees(upperUnder, false, crystalSpots, random);
    this.scatterRocks(random);
    this.placeCrystals(crystalSpots, lowerTop, upperUnder);

    const spawnTop = lowerTop[LOWER.cx + WORLD_X * LOWER.cz];
    let spawnY = (spawnTop < 0 ? LOWER.base : spawnTop) + 1.2;
    while (this.isSolid(LOWER.cx, Math.floor(spawnY), LOWER.cz) && spawnY < WORLD_Y - 4) spawnY += 1;
    this.spawn = { x: LOWER.cx + 0.5, y: spawnY, z: LOWER.cz + 0.5 };
  }

  /** The warm island below: a lens of grass, dirt and stone with sandy shores. */
  carveLowerIsland(x, z, lowerTop) {
    const dx = x - LOWER.cx;
    const dz = z - LOWER.cz;
    const dist = Math.hypot(dx, dz);
    const wobble = 0.86 + fbm2(x * 0.075 + 4.2, z * 0.075 - 1.7, 3) * 0.28;
    const radius = LOWER.radius * wobble;
    const t = 1 - dist / radius;
    if (t <= 0) return;
    const top = LOWER.base + Math.floor(t * 6.5 + fbm2(x * 0.16, z * 0.16, 17) * 2.6);
    const thickness = 3 + Math.floor(t * 12 + noise2(x * 0.2, z * 0.2, 23) * 2);
    const bottom = Math.max(0, top - thickness);
    for (let y = bottom; y <= top; y += 1) {
      let id = STONE;
      if (y === top) id = t < 0.16 ? SAND : GRASS;
      else if (y > top - 3) id = DIRT;
      else if (hash2(x, y * 7 + z, 31) < 0.02) id = GLOW;
      this.data[this.index(x, y, z)] = id;
    }
    lowerTop[x + WORLD_X * z] = top;

    // A few boulders and lit seams break up the warm island's surface.
    if (t > 0.25 && hash2(x, z, 107) < 0.05) {
      this.data[this.index(x, top + 1, z)] = hash2(x, z, 109) < 0.3 ? GLOW : STONE;
    }
  }

  /** The cold inverted island above: the same lens upside down, grass on its underneath. */
  carveUpperIsland(x, z, upperUnder) {
    const dx = x - UPPER.cx;
    const dz = z - UPPER.cz;
    const dist = Math.hypot(dx, dz);
    const wobble = 0.84 + fbm2(x * 0.08 - 9.1, z * 0.08 + 3.4, 41) * 0.3;
    const radius = UPPER.radius * wobble;
    const t = 1 - dist / radius;
    if (t <= 0) return;
    const under = UPPER.underside + 1 - Math.floor(t * 2 + fbm2(x * 0.15 + 6, z * 0.15 + 2, 53) * 1.2);
    const thickness = 3 + Math.floor(t * 11 + noise2(x * 0.19, z * 0.19, 59) * 2);
    for (let y = under; y <= Math.min(WORLD_Y - 1, under + thickness); y += 1) {
      let id = STONE;
      if (y === under) id = t < 0.14 ? SAND : hash2(x, z, 67) < 0.03 ? GLOW : GRASS;
      else if (y < under + 3) id = DIRT;
      else if (hash2(x, y * 11 + z, 61) < 0.025) id = GLOW;
      this.data[this.index(x, y, z)] = id;
    }
    upperUnder[x + WORLD_X * z] = under;

    // Hanging stone drips give the underside a silhouette instead of a smooth dome.
    if (t > 0.3 && hash2(x, z, 97) < 0.15) {
      const length = 1 + Math.floor(hash2(x, z, 101) * 2);
      for (let k = 1; k <= length; k += 1) {
        const y = under - k;
        if (y < 2 || this.isSolid(x, y, z)) break;
        this.data[this.index(x, y, z)] = k === length && hash2(x, z, 103) < 0.22 ? GLOW : STONE;
      }
    }
  }

  /** Three crystal columns on each island, spread far enough apart to make you travel. */
  pickCrystalSpots(lowerTop, upperUnder, random) {
    const spots = [];
    const rings = [
      { cx: LOWER.cx, cz: LOWER.cz, r: LOWER.radius * 0.62, top: lowerTop, up: true },
      { cx: UPPER.cx, cz: UPPER.cz, r: UPPER.radius * 0.62, top: upperUnder, up: false },
    ];
    for (const ring of rings) {
      const base = random() * Math.PI * 2;
      for (let i = 0; i < 3; i += 1) {
        const angle = base + (i * Math.PI * 2) / 3 + (random() - 0.5) * 0.4;
        const ringRadius = ring.r * (0.82 + random() * 0.14);
        let x = 0;
        let z = 0;
        for (let attempt = 0; attempt < 24; attempt += 1) {
          const r = ringRadius * (1 - attempt * 0.045);
          x = Math.round(ring.cx + Math.cos(angle) * r);
          z = Math.round(ring.cz + Math.sin(angle) * r);
          if (x < 2 || z < 2 || x > WORLD_X - 3 || z > WORLD_Z - 3) continue;
          const surface = ring.top[x + WORLD_X * z];
          if (surface >= 0) break;
        }
        spots.push({ x, z, up: ring.up });
      }
    }
    return spots;
  }

  /** Trunks and leaf blobs: up from the lower island, hanging down from the inverted one. */
  plantTrees(surface, upward, crystalSpots, random) {
    const attempts = upward ? 26 : 16;
    let planted = 0;
    for (let i = 0; i < attempts && planted < (upward ? 11 : 7); i += 1) {
      const x = 3 + Math.floor(random() * (WORLD_X - 6));
      const z = 3 + Math.floor(random() * (WORLD_Z - 6));
      const level = surface[x + WORLD_X * z];
      if (level < 0) continue;
      if (crystalSpots.some((s) => s.up === upward && Math.hypot(s.x - x, s.z - z) < 6)) continue;
      const height = 4 + Math.floor(random() * 3);
      const dir = upward ? 1 : -1;
      const tip = level + dir * (height + 1);
      if (tip < 3 || tip > WORLD_Y - 4) continue;
      for (let k = 1; k <= height; k += 1) {
        const y = level + dir * k;
        if (!this.isSolid(x, y, z)) this.data[this.index(x, y, z)] = WOOD;
      }
      for (let dy = -2; dy <= 2; dy += 1) {
        const r = dy === 0 ? 2 : Math.abs(dy) === 1 ? 2 : 1;
        for (let ddx = -r; ddx <= r; ddx += 1) {
          for (let ddz = -r; ddz <= r; ddz += 1) {
            if (ddx * ddx + ddz * ddz + dy * dy * 1.6 > r * r + 1) continue;
            const lx = x + ddx;
            const ly = tip + dy;
            const lz = z + ddz;
            if (!this.inside(lx, ly, lz)) continue;
            if (this.isSolid(lx, ly, lz)) continue;
            if (hash2(lx, ly * 3 + lz, 71) < 0.12) continue;
            this.data[this.index(lx, ly, lz)] = LEAVES;
          }
        }
      }
      planted += 1;
    }
  }

  /** Loose rocks drifting in the gap between the islands, some lit and some grassy. */
  scatterRocks(random) {
    for (let i = 0; i < 9; i += 1) {
      const angle = random() * Math.PI * 2;
      const dist = 13 + random() * 15;
      const cx = Math.round(LOWER.cx + Math.cos(angle) * dist);
      const cz = Math.round(LOWER.cz + Math.sin(angle) * dist);
      const cy = 17 + Math.floor(random() * 16);
      const rx = 1.6 + random() * 1.8;
      const ry = 1.2 + random() * 1.5;
      const rz = 1.6 + random() * 1.8;
      const lit = random() < 0.55;
      for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx += 1) {
        for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy += 1) {
          for (let dz = -Math.ceil(rz); dz <= Math.ceil(rz); dz += 1) {
            if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (dz * dz) / (rz * rz) > 1) continue;
            const x = cx + dx;
            const y = cy + dy;
            const z = cz + dz;
            if (!this.inside(x, y, z)) continue;
            if (this.isSolid(x, y, z)) continue;
            this.data[this.index(x, y, z)] = lit && hash2(x, y + z, 83) < 0.16 ? GLOW : STONE;
          }
        }
      }
      // Look only at the rock's own column, not the whole world column: heightAt would find the inverted
      // island overhead and repaint its underside as grass.
      let topY = -1;
      for (let y = Math.min(WORLD_Y - 1, cy + Math.ceil(ry) + 1); y >= cy - Math.ceil(ry); y -= 1) {
        if (this.isSolid(cx, y, cz)) { topY = y; break; }
      }
      if (topY > 0 && this.get(cx, topY, cz) === STONE) this.data[this.index(cx, topY, cz)] = GRASS;
    }
  }

  /**
   * The nearest free crystal column to (sx, sz) on one face: a column with solid ground and room for the
   * crystal above (or below) it that no other crystal already owns. Null when the whole search area is used.
   */
  crystalColumn(field, up, sx, sz, taken) {
    for (let r = 0; r <= 9; r += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = sx + dx;
          const z = sz + dz;
          if (!this.inside(x, 2, z)) continue;
          const surface = field[x + WORLD_X * z];
          if (surface < 0) continue;
          const y = up ? surface + 1 : surface - 1;
          if (y < 1 || y > WORLD_Y - 2) continue;
          if (taken.has(x + ',' + z)) continue;
          return { x, z, surface };
        }
      }
    }
    return null;
  }

  /** Sit one glowing crystal on a column and clear the leaves around it so it reads from a distance. */
  plantCrystal(x, z, surface, up, taken) {
    const y = up ? surface + 1 : surface - 1;
    this.data[this.index(x, y, z)] = CRYSTAL;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          if (dy === 0 && dx === 0 && dz === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          if (!this.inside(nx, ny, nz)) continue;
          if (this.get(nx, ny, nz) === LEAVES) this.data[this.index(nx, ny, nz)] = AIR;
        }
      }
    }
    taken.add(x + ',' + z);
    this.crystals.push({ x, y, z, up, alive: true, surface });
  }

  /**
   * Sit a glowing crystal on each chosen column and remember it for the goal and the beams. Every face is
   * topped up to three, so a seed whose noise nudged a chosen column off the island still gives six crystals
   * and a goal you can actually finish.
   */
  placeCrystals(spots, lowerTop, upperUnder) {
    this.crystals = [];
    const taken = new Set();
    for (const spot of spots) {
      const field = spot.up ? lowerTop : upperUnder;
      const column = this.crystalColumn(field, spot.up, spot.x, spot.z, taken);
      if (column) this.plantCrystal(column.x, column.z, column.surface, spot.up, taken);
    }
    const faces = [
      { field: lowerTop, up: true, cx: LOWER.cx, cz: LOWER.cz },
      { field: upperUnder, up: false, cx: UPPER.cx, cz: UPPER.cz },
    ];
    for (const face of faces) {
      while (this.crystals.filter((c) => c.up === face.up).length < 3 && this.crystals.length < CRYSTALS_TOTAL) {
        const column = this.crystalColumn(face.field, face.up, face.cx, face.cz, taken);
        if (!column) break;
        this.plantCrystal(column.x, column.z, column.surface, face.up, taken);
      }
    }
  }

  /** Step along a ray and return the first solid voxel it enters, with the face it hit. */
  raycast(origin, direction, maxDistance) {
    const step = 0.02;
    let px = Math.floor(origin.x);
    let py = Math.floor(origin.y);
    let pz = Math.floor(origin.z);
    for (let t = 0; t <= maxDistance; t += step) {
      const x = Math.floor(origin.x + direction.x * t);
      const y = Math.floor(origin.y + direction.y * t);
      const z = Math.floor(origin.z + direction.z * t);
      if (x === px && y === py && z === pz && t > 0) continue;
      if (this.isSolid(x, y, z)) {
        if (y > py) return { x, y, z, nx: 0, ny: -1, nz: 0 };
        if (y < py) return { x, y, z, nx: 0, ny: 1, nz: 0 };
        if (x > px) return { x, y, z, nx: -1, ny: 0, nz: 0 };
        if (x < px) return { x, y, z, nx: 1, ny: 0, nz: 0 };
        if (z > pz) return { x, y, z, nx: 0, ny: 0, nz: -1 };
        return { x, y, z, nx: 0, ny: 0, nz: 1 };
      }
      px = x;
      py = y;
      pz = z;
    }
    return null;
  }
}
