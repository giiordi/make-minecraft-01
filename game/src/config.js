// Updrift's tuning table: world size, the eight block kinds and their face colours, the player's
// body and movement, and where the void starts on either side of the world.

export const WORLD_X = 64;
export const WORLD_Z = 64;
export const WORLD_Y = 64;
export const CHUNK = 16;

export const STEP = 1 / 60;

/** How high the lower island rises and where the inverted island's walkable underside hangs. */
export const LOWER = { cx: 31, cz: 32, radius: 18, base: 8 };
export const UPPER = { cx: 33, cz: 31, radius: 17, underside: 36 };

/** Past these altitudes there is nothing left to stand on. */
export const VOID_LOW = -10;
export const VOID_HIGH = 78;

export const CRYSTALS_TOTAL = 6;

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const SAND = 6;
export const CRYSTAL = 7;
export const GLOW = 8;

/** The eight block kinds, in hotbar order. Colours are per face: top, side, bottom. */
export const BLOCKS = [
  { id: AIR, name: 'air', top: 0x000000, side: 0x000000, bottom: 0x000000, glow: false },
  { id: GRASS, name: 'grass', top: 0x8fd39a, side: 0x9a7050, bottom: 0x7ac78e, glow: false },
  { id: DIRT, name: 'dirt', top: 0xa87455, side: 0x9a6a4c, bottom: 0x835a41, glow: false },
  { id: STONE, name: 'stone', top: 0x8a97ab, side: 0x78849a, bottom: 0x66718a, glow: false },
  { id: WOOD, name: 'wood', top: 0xd0a973, side: 0xb98f5c, bottom: 0xa47d4e, glow: false },
  { id: LEAVES, name: 'leaves', top: 0x4fb08d, side: 0x449a7c, bottom: 0x398469, glow: false },
  { id: SAND, name: 'sand', top: 0xf0dfb0, side: 0xe6d3a0, bottom: 0xd6c08d, glow: false },
  { id: CRYSTAL, name: 'crystal', top: 0x8ff8ff, side: 0x63e6fb, bottom: 0x3fc9ea, glow: true },
  { id: GLOW, name: 'glowstone', top: 0xffd98a, side: 0xffc266, bottom: 0xf0a94c, glow: true },
];

export const HOTBAR = [GRASS, DIRT, STONE, WOOD, LEAVES, SAND, CRYSTAL, GLOW];

export const PLAYER = {
  halfWidth: 0.3,
  height: 1.8,
  eye: 1.62,
  walkSpeed: 5.0,
  sprintSpeed: 7.4,
  accel: 46,
  airAccel: 14,
  friction: 12,
  gravity: 26,
  jumpSpeed: 9.4,
  maxFall: 26,
  reach: 6,
};

/** Radians of camera turn per pixel of mouse movement, and how far up or down the view may tilt. */
export const LOOK_SENSITIVITY = 0.0022;
export const PITCH_LIMIT = 1.54;

/** The inverted island is washed with this cold light so the two faces read apart at a glance. */
export const FROST = 0x9fe8ff;
export const FROST_HEIGHT = 30;

/** The sky's colours, used for fog, background and the distant glow. */
export const SKY = {
  top: '#0a1020',
  mid: '#233a5c',
  horizon: '#5d7f9e',
  fog: 0x40597a,
  sun: 0xffe6bd,
  ambient: 0x7d9bd1,
};
