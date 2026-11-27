// The drifter: a first-person body that falls toward whichever way gravity points. Gravity is a sign,
// so every rule here is written once and works both ways up — walking, jumping off a ceiling, landing
// on the underside of the inverted island, and dying in the void on either side.
import { PLAYER, STEP, WORLD_X, WORLD_Y, WORLD_Z } from './config.js';

export class Player {
  constructor() {
    this.pos = { x: 32, y: 20, z: 32 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = -0.15;
    this.gravity = -1;
    this.onGround = false;
    this.coyote = 0;
    this.walked = 0;
  }

  reset(spawn) {
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.gravity = -1;
    this.onGround = false;
    this.coyote = 0;
    this.yaw = Math.PI * 0.15;
    this.pitch = -0.12;
    this.walked = 0;
  }

  flip() {
    this.gravity *= -1;
    this.onGround = false;
    this.vel.y = -this.gravity * 0.6;
    this.coyote = 0;
  }

  eyePosition() {
    const eye = this.gravity < 0 ? this.pos.y + PLAYER.eye : this.pos.y + (PLAYER.height - PLAYER.eye);
    return { x: this.pos.x, y: eye, z: this.pos.z };
  }

  forward() {
    const cp = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cp,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cp,
    };
  }

  /** Does the body's box at this position overlap a solid voxel? */
  collides(world, x, y, z) {
    if (y < -40 || y > 120) return false;
    const minX = Math.floor(x - PLAYER.halfWidth + 0.001);
    const maxX = Math.floor(x + PLAYER.halfWidth - 0.001);
    const minY = Math.floor(y + 0.001);
    const maxY = Math.floor(y + PLAYER.height - 0.001);
    const minZ = Math.floor(z - PLAYER.halfWidth + 0.001);
    const maxZ = Math.floor(z + PLAYER.halfWidth - 0.001);
    for (let bx = minX; bx <= maxX; bx += 1) {
      if (bx < 0 || bx >= WORLD_X) continue;
      for (let bz = minZ; bz <= maxZ; bz += 1) {
        if (bz < 0 || bz >= WORLD_Z) continue;
        for (let by = minY; by <= maxY; by += 1) {
          if (by < 0 || by >= WORLD_Y) continue;
          if (world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  /** Move one axis, stopping exactly at the surface it meets, and report whether it was blocked. */
  sweep(world, axis, delta) {
    if (delta === 0) return false;
    const target = { ...this.pos };
    target[axis] += delta;
    if (!this.collides(world, target.x, target.y, target.z)) {
      this.pos[axis] = target[axis];
      return false;
    }
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 14; i += 1) {
      const mid = (lo + hi) / 2;
      const probe = { ...this.pos };
      probe[axis] += delta * mid;
      if (this.collides(world, probe.x, probe.y, probe.z)) hi = mid;
      else lo = mid;
    }
    this.pos[axis] += delta * Math.max(0, lo - 0.0008);
    this.vel[axis] = 0;
    return true;
  }

  update(dt, command, world) {
    const wish = { x: 0, z: 0 };
    if (command.forward) wish.z -= 1;
    if (command.back) wish.z += 1;
    if (command.left) wish.x -= 1;
    if (command.right) wish.x += 1;
    const length = Math.hypot(wish.x, wish.z);
    if (length > 0) {
      wish.x /= length;
      wish.z /= length;
    }
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const worldX = wish.x * cos - wish.z * sin;
    const worldZ = -wish.x * sin - wish.z * cos;

    const speed = command.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const accel = this.onGround ? PLAYER.accel : PLAYER.airAccel;
    const desiredX = worldX * speed;
    const desiredZ = worldZ * speed;
    const rate = Math.min(1, accel * dt / Math.max(1, speed));
    this.vel.x += (desiredX - this.vel.x) * rate;
    this.vel.z += (desiredZ - this.vel.z) * rate;
    if (length === 0 && this.onGround) {
      const damping = Math.max(0, 1 - PLAYER.friction * dt);
      this.vel.x *= damping;
      this.vel.z *= damping;
    }

    this.coyote = Math.max(0, this.coyote - dt);
    if (command.jump && (this.onGround || this.coyote > 0)) {
      this.vel.y = -this.gravity * PLAYER.jumpSpeed;
      this.onGround = false;
      this.coyote = 0;
    }

    this.vel.y += PLAYER.gravity * this.gravity * dt;
    const limit = PLAYER.maxFall;
    if (Math.abs(this.vel.y) > limit) this.vel.y = Math.sign(this.vel.y) * limit;

    const maxStep = Math.max(
      Math.abs(this.vel.x * dt),
      Math.abs(this.vel.y * dt),
      Math.abs(this.vel.z * dt),
    );
    const steps = Math.max(1, Math.min(12, Math.ceil(maxStep / 0.2)));
    const sub = dt / steps;
    const wasGrounded = this.onGround;
    this.onGround = false;
    for (let i = 0; i < steps; i += 1) {
      // sweep() zeroes the velocity it stops, so remember which way we were falling before it lands.
      const fallSign = Math.sign(this.vel.y);
      const blockedY = this.sweep(world, 'y', this.vel.y * sub);
      if (blockedY && fallSign * this.gravity > 0) {
        this.onGround = true;
        this.coyote = 0;
      }
      this.sweep(world, 'x', this.vel.x * sub);
      this.sweep(world, 'z', this.vel.z * sub);
    }
    if (this.onGround) {
      this.coyote = 0.1;
      this.walked += Math.hypot(this.vel.x, this.vel.z) * dt;
    } else if (wasGrounded) {
      this.coyote = 0.1;
    }
    return STEP;
  }
}
