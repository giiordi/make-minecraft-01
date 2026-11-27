// Drawing: the three.js scene for Updrift — a gradient dusk sky, stars, one merged mesh per chunk
// built from the world's visible block faces, glow blocks in their own unlit mesh, crystal beams,
// a block highlight, and a small particle system for break/place/pickup feedback.
import { BLOCKS, CHUNK, CRYSTAL, FROST, FROST_HEIGHT, SKY, WORLD_X, WORLD_Y, WORLD_Z } from './config.js';
import { hash2 } from './rng.js';

const THREE = window.THREE;

// Cube faces from the classic voxel layout: corners in an order that keeps the winding outward.
const FACES = [
  { dir: [-1, 0, 0], corners: [[0, 1, 0], [0, 0, 0], [0, 1, 1], [0, 0, 1]], shade: 1 },
  { dir: [1, 0, 0], corners: [[1, 1, 1], [1, 0, 1], [1, 1, 0], [1, 0, 0]], shade: 1 },
  { dir: [0, -1, 0], corners: [[1, 0, 1], [0, 0, 1], [1, 0, 0], [0, 0, 0]], shade: 3 },
  { dir: [0, 1, 0], corners: [[0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]], shade: 0 },
  { dir: [0, 0, -1], corners: [[1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]], shade: 2 },
  { dir: [0, 0, 1], corners: [[0, 1, 1], [1, 1, 1], [0, 0, 1], [1, 0, 1]], shade: 1 },
];
const SHADE_TOP = 1.0;
const SHADE_SIDE = 0.82;
const SHADE_BOTTOM = 0.62;

const FROST_COLOUR = new THREE.Color(FROST);

function faceColour(id, shade, x, y, z) {
  const block = BLOCKS[id];
  const base = shade === 0 ? block.top : shade === 3 ? block.bottom : block.side;
  const factor = (shade === 0 ? SHADE_TOP : shade === 3 ? SHADE_BOTTOM : SHADE_SIDE)
    * (0.93 + hash2(x * 3 + shade, y * 7 + z * 5, id) * 0.14);
  const colour = new THREE.Color(base);
  colour.multiplyScalar(block.glow ? Math.min(1, factor + 0.18) : factor);
  // Both the upper island's top and its walkable underside take the cold wash; the underside is what you see
  // from the ground, so leaving it warm made the inverted island read like the lower one.
  if (!block.glow && y >= FROST_HEIGHT) colour.lerp(FROST_COLOUR, shade === 3 ? 0.16 : 0.1);
  return colour;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if ('outputColorSpace' in this.renderer) this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = makeSkyTexture();
    this.scene.fog = new THREE.Fog(SKY.fog, 52, 150);

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 400);
    this.camera.rotation.order = 'YXZ';

    this.scene.add(new THREE.HemisphereLight(0xd9ecff, 0x4b3b45, 0.58));
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const sun = new THREE.DirectionalLight(0xffe3ba, 1.15);
    sun.position.set(38, 74, 22);
    this.scene.add(sun);
    // A soft fill from below lights the inverted island's underside, which is a ceiling from above.
    const underglow = new THREE.DirectionalLight(0xbfe2ff, 0.42);
    underglow.position.set(-20, -60, 30);
    this.scene.add(underglow);
    const rim = new THREE.DirectionalLight(0x66e0ff, 0.25);
    rim.position.set(-40, 20, -18);
    this.scene.add(rim);

    this.starField = makeStars();
    this.scene.add(this.starField);

    this.chunkMeshes = new Map();
    this.solidMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }),
    );
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    this.beamGroup = new THREE.Group();
    this.scene.add(this.beamGroup);

    this.particles = new ParticleBurst();
    this.scene.add(this.particles.points);
    this.roll = 0;
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Build every chunk mesh for a world, dropping whatever was there before. */
  attach(world) {
    for (const mesh of this.chunkMeshes.values()) {
      this.scene.remove(mesh);
      disposeGroup(mesh);
    }
    this.chunkMeshes.clear();
    for (let cx = 0; cx < WORLD_X / CHUNK; cx += 1) {
      for (let cz = 0; cz < WORLD_Z / CHUNK; cz += 1) this.rebuildChunk(world, cx, cz);
    }
  }

  /** Rebuild only the chunks the world marked dirty since the last frame. */
  sync(world) {
    if (world.dirty.size === 0) return;
    for (const key of world.dirty) {
      const [cx, cz] = key.split(',').map(Number);
      this.rebuildChunk(world, cx, cz);
    }
    world.dirty.clear();
  }

  rebuildChunk(world, cx, cz) {
    const positions = [];
    const normals = [];
    const colours = [];
    const glowPositions = [];
    const glowNormals = [];
    const glowColours = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    for (let x = x0; x < x0 + CHUNK; x += 1) {
      for (let z = z0; z < z0 + CHUNK; z += 1) {
        for (let y = 0; y < WORLD_Y; y += 1) {
          const id = world.get(x, y, z);
          if (id === 0 || id === CRYSTAL) continue;
          const glow = BLOCKS[id].glow;
          const P = glow ? glowPositions : positions;
          const N = glow ? glowNormals : normals;
          const C = glow ? glowColours : colours;
          for (const face of FACES) {
            if (world.isSolid(x + face.dir[0], y + face.dir[1], z + face.dir[2])) continue;
            emitFace(P, N, C, world, x, y, z, face, faceColour(id, face.shade, x, y, z), id);
          }
        }
      }
    }
    this.applyChunk(cx, cz, positions, normals, colours, glowPositions, glowNormals, glowColours);
  }

  applyChunk(cx, cz, positions, normals, colours, glowPositions, glowNormals, glowColours) {
    const key = cx + ',' + cz;
    const old = this.chunkMeshes.get(key);
    if (old) {
      this.scene.remove(old);
      disposeGroup(old);
    }
    if (positions.length === 0 && glowPositions.length === 0) return;
    const group = new THREE.Group();
    if (positions.length > 0) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      geometry.computeBoundingSphere();
      group.add(new THREE.Mesh(geometry, this.solidMaterial));
    }
    if (glowPositions.length > 0) {
      const glowGeometry = new THREE.BufferGeometry();
      glowGeometry.setAttribute('position', new THREE.Float32BufferAttribute(glowPositions, 3));
      glowGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(glowNormals, 3));
      glowGeometry.setAttribute('color', new THREE.Float32BufferAttribute(glowColours, 3));
      glowGeometry.computeBoundingSphere();
      group.add(new THREE.Mesh(glowGeometry, this.glowMaterial));
    }
    group.userData.key = key;
    this.scene.add(group);
    this.chunkMeshes.set(key, group);
  }

  /** Thin light columns over the crystals still waiting to be found. */
  setCrystals(crystals) {
    for (const child of this.beamGroup.children.slice()) {
      this.beamGroup.remove(child);
      child.geometry.dispose();
      child.material.dispose();
    }
    for (const crystal of crystals) {
      if (!crystal.alive) continue;
      const height = 18;
      const geometry = new THREE.CylinderGeometry(0.028, 0.028, height, 5, 1, true);
      const material = new THREE.MeshBasicMaterial({
        color: 0x8ff8ff, transparent: true, opacity: 0.28,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(geometry, material);
      beam.position.set(crystal.x + 0.5, crystal.y + 0.5 + (crystal.up ? height / 2 : -height / 2), crystal.z + 0.5);
      this.beamGroup.add(beam);

      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshBasicMaterial({ color: 0xd4feff }),
      );
      gem.position.set(crystal.x + 0.5, crystal.y + 0.5, crystal.z + 0.5);
      gem.userData.spin = 0.6 + Math.random() * 0.5;
      this.beamGroup.add(gem);
      const halo = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.72, 0),
        new THREE.MeshBasicMaterial({ color: 0x6fe4ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      halo.position.copy(gem.position);
      halo.userData.spin = -0.35;
      this.beamGroup.add(halo);
    }
  }

  burst(x, y, z, colour, count = 16, spread = 0.35) {
    this.particles.burst(x, y, z, colour, count, spread);
  }

  /** A brief camera tilt when gravity flips, so the world turning over is felt, not just announced. */
  flipKick(direction) {
    this.roll = 0.07 * direction;
  }

  /** Point the camera from the player's eyes (or a slow orbit on the title screen). */
  render(state, dt) {
    const { player, mode, time } = state;
    if (mode === 'title' || mode === 'won' || mode === 'lost') {
      const angle = 0.95 + time * 0.05;
      const radius = 40;
      this.camera.position.set(32 + Math.cos(angle) * radius, 30 + Math.sin(time * 0.16) * 2.5, 32 + Math.sin(angle) * radius);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(30, 26, 30);
      this.roll = 0;
    } else {
      const eye = player.eyePosition();
      this.camera.position.set(eye.x, eye.y, eye.z);
      this.roll += (0 - this.roll) * Math.min(1, dt * 9);
      this.camera.rotation.set(player.pitch, player.yaw, this.roll);
    }
    if (this.highlight && state.target) {
      const t = state.target;
      this.highlight.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
      this.highlight.visible = true;
    } else {
      this.highlight.visible = false;
    }
    for (const child of this.beamGroup.children) {
      if (child.userData.spin) child.rotation.y += child.userData.spin * dt;
    }
    this.particles.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

/**
 * Emit one block face as four tiles with their own brightness, so a wide wall of one block kind still
 * reads as stacked blocks instead of a flat slab. Tiles follow the same winding as the cube faces.
 */
function emitFace(P, N, C, world, x, y, z, face, colour, id) {
  const [c0, c1, c2, c3] = face.corners;
  const at = (u, v) => {
    const ax = c0[0] + (c1[0] - c0[0]) * u;
    const ay = c0[1] + (c1[1] - c0[1]) * u;
    const az = c0[2] + (c1[2] - c0[2]) * u;
    const bx = c2[0] + (c3[0] - c2[0]) * u;
    const by = c2[1] + (c3[1] - c2[1]) * u;
    const bz = c2[2] + (c3[2] - c2[2]) * u;
    return [ax + (bx - ax) * v, ay + (by - ay) * v, az + (bz - az) * v];
  };
  for (let i = 0; i < 2; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      const tile = 0.92 + hash2(x * 31 + i * 7, z * 17 + y * 13 + j * 29, id) * 0.16;
      const quad = [at(i / 2, j / 2), at((i + 1) / 2, j / 2), at(i / 2, (j + 1) / 2), at((i + 1) / 2, (j + 1) / 2)];
      for (const index of [0, 1, 2, 3, 1, 2]) {
        const corner = quad[index];
        const ao = BLOCKS[id].glow ? 1 : cornerOcclusion(world, x, y, z, face, corner);
        P.push(x + corner[0], y + corner[1], z + corner[2]);
        N.push(face.dir[0], face.dir[1], face.dir[2]);
        C.push(colour.r * ao * tile, colour.g * ao * tile, colour.b * ao * tile);
      }
    }
  }
}

/**
 * Cheap voxel ambient occlusion: a face corner darkens when the blocks beside and past it are solid,
 * which gives every ledge and overhang a readable edge without a lighting pass.
 */
function cornerOcclusion(world, x, y, z, face, corner) {
  const axis = face.dir[0] !== 0 ? 0 : face.dir[1] !== 0 ? 1 : 2;
  const others = [0, 1, 2].filter((a) => a !== axis);
  const base = [x + face.dir[0], y + face.dir[1], z + face.dir[2]];
  const a = others[0];
  const b = others[1];
  const sa = corner[a] ? 1 : -1;
  const sb = corner[b] ? 1 : -1;
  const sideA = [base[0], base[1], base[2]];
  sideA[a] += sa;
  const sideB = [base[0], base[1], base[2]];
  sideB[b] += sb;
  const cornerCell = [base[0], base[1], base[2]];
  cornerCell[a] += sa;
  cornerCell[b] += sb;
  const solid = (p) => (world.isSolid(p[0], p[1], p[2]) ? 1 : 0);
  const one = solid(sideA);
  const two = solid(sideB);
  const three = solid(cornerCell);
  const level = one && two ? 0 : 3 - (one + two + three);
  return 0.62 + (level / 3) * 0.38;
}

/** Free the geometries a chunk group owns; the two materials and textures are shared. */
function disposeGroup(group) {
  for (const child of group.children) {
    if (child.geometry) child.geometry.dispose();
  }
}

/** A vertical gradient painted into a canvas, used as the scene background and fog colour key. */
function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, SKY.top);
  gradient.addColorStop(0.55, SKY.mid);
  gradient.addColorStop(0.82, SKY.horizon);
  gradient.addColorStop(1, '#1b2a3f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2, 256);
  const texture = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeStars() {
  const positions = [];
  const colours = [];
  for (let i = 0; i < 420; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.9);
    const radius = 150 + Math.random() * 60;
    positions.push(Math.cos(theta) * Math.sin(phi) * radius, Math.cos(phi) * radius + 20, Math.sin(theta) * Math.sin(phi) * radius);
    const warmth = Math.random();
    colours.push(0.65 + warmth * 0.35, 0.78 + warmth * 0.2, 1.0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const material = new THREE.PointsMaterial({
    size: 1.1, vertexColors: true, transparent: true, opacity: 0.75,
    depthWrite: false, sizeAttenuation: true, fog: false,
  });
  return new THREE.Points(geometry, material);
}

/** A fixed pool of short-lived coloured points: block dust, pickup sparks and flip motes. */
class ParticleBurst {
  constructor(max = 500) {
    this.max = max;
    this.cursor = 0;
    this.positions = new Float32Array(max * 3);
    this.colours = new Float32Array(max * 3);
    this.velocities = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colours, 3));
    for (let i = 0; i < max; i += 1) this.positions[i * 3 + 1] = -1000;
    this.material = new THREE.PointsMaterial({
      size: 0.16, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  burst(x, y, z, colour, count, spread) {
    const c = new THREE.Color(colour);
    for (let i = 0; i < count; i += 1) {
      const index = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      this.positions[index * 3] = x + (Math.random() - 0.5) * spread;
      this.positions[index * 3 + 1] = y + (Math.random() - 0.5) * spread;
      this.positions[index * 3 + 2] = z + (Math.random() - 0.5) * spread;
      const speed = 1.4 + Math.random() * 2.6;
      this.velocities[index * 3] = (Math.random() - 0.5) * speed;
      this.velocities[index * 3 + 1] = Math.random() * speed;
      this.velocities[index * 3 + 2] = (Math.random() - 0.5) * speed;
      const shade = 0.75 + Math.random() * 0.45;
      this.colours[index * 3] = c.r * shade;
      this.colours[index * 3 + 1] = c.g * shade;
      this.colours[index * 3 + 2] = c.b * shade;
      this.life[index] = 0.5 + Math.random() * 0.5;
    }
  }

  update(dt) {
    let alive = false;
    for (let i = 0; i < this.max; i += 1) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -1000;
        continue;
      }
      alive = true;
      this.velocities[i * 3 + 1] -= 9 * dt;
      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
    }
    if (alive) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
  }
}

