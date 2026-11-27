// Seeded randomness: one small PRNG for the world and a smooth value-noise field over it, so every
// seed carves the same islands, trees, rocks and crystals.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 0..1 hash of two integers, for per-column jitter that never depends on call order. */
export function hash2(x, z, salt = 0) {
  // The constant keeps the origin from hashing to itself, which would flatten the first noise cell.
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(salt | 0, 2147483647) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

/** Smooth value noise on a lattice, in 0..1. */
export function noise2(x, z, salt = 0) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz, salt);
  const b = hash2(ix + 1, iz, salt);
  const c = hash2(ix, iz + 1, salt);
  const d = hash2(ix + 1, iz + 1, salt);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}

/** Two octaves of value noise, still in 0..1, for island silhouettes. */
export function fbm2(x, z, salt = 0) {
  return noise2(x, z, salt) * 0.65 + noise2(x * 2.1 + 5.3, z * 2.1 - 2.7, salt + 11) * 0.35;
}
