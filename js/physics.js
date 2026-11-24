import * as THREE from 'three';

export const UNIT_SCALE = 32; // 1 metro 3D = 32 unidades Source (u/s)
const BASE_SPEED = 250 / UNIT_SCALE; // 7.8125 m/s = 250 u/s
const BHOP_MAX_SPEED = BASE_SPEED * 1.35; // 135% (~338 u/s)
const SURF_MAX_SPEED = BASE_SPEED * 2.20; // 220% (550 u/s)
const AIR_WISH_CAP = 30 / UNIT_SCALE; // Límite clásico Source en el aire (30 u/s)
const AIR_ACCELERATE = 115;
const GROUND_ACCELERATE = 14;
const GROUND_FRICTION = 6.2;
const STOP_SPEED = 100 / UNIT_SCALE;
const JUMP_IMPULSE = 9.05;

export class SourcePhysicsController {
  constructor(soundEngine) {
    this.sound = soundEngine;

    this.position = new THREE.Vector3(0, 1, 0); // Posición de los pies de Irene
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;

    this.playerRadius = 0.42;
    this.standHeight = 1.75;
    this.crouchHeight = 1.15;
    this.crouchAmount = 0;
    this.eyeHeight = 1.62;

    this.grounded = false;
    this.isSurfing = false;
    this.isCrouching = false;
    this.groundNormal = new THREE.Vector3(0, 1, 0);
    this.surfNormal = new THREE.Vector3(0, 1, 0);
    this.groundSurface = 'concrete';

    // Bunny Hop y Buffering
    this.jumpBufferTimer = 0;
    this.timeSinceLanded = 999;
    this.bhopCombo = 0;
    this.stepSoundDist = 0;

    // Modos de consola de desarrollador
    this.godMode = false;
    this.noclip = false;
    this.gravityUnits = 800; // Valor estándar Source
    this.savedState = null;

    // Entradas activas
    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      crouch: false
    };

    // Callbacks hacia el motor principal
    this.onBhopPulse = null;
    this.onRelicCollected = null;
    this.onPlayerFall = null;
    this.onPlayerHit = null;
    this.onLevelComplete = null;
    this.onNearValve = null;

    // Vectores pre-asignados (Zero-GC)
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wishDir = new THREE.Vector3();
    this._localPos = new THREE.Vector3();
    this._closestLocal = new THREE.Vector3();
    this._localDelta = new THREE.Vector3();
    this._worldNormal = new THREE.Vector3();
    this._centerPos = new THREE.Vector3();
  }

  resetToSpawn(spawnPos, spawnYaw = 0) {
    this.position.copy(spawnPos);
    this.velocity.set(0, 0, 0);
    this.yaw = spawnYaw;
    this.pitch = 0;
    this.roll = 0;
    this.crouchAmount = 0;
    this.grounded = false;
    this.isSurfing = false;
    this.jumpBufferTimer = 0;
    this.bhopCombo = 0;
    this.stepSoundDist = 0;
  }

  clearInputs() {
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.crouch = false;
  }

  savePosition() {
    this.savedState = {
      pos: this.position.clone(),
      vel: this.velocity.clone(),
      yaw: this.yaw,
      pitch: this.pitch
    };
    return this.savedState;
  }

  loadPosition() {
    if (!this.savedState) return false;
    this.position.copy(this.savedState.pos);
    this.velocity.copy(this.savedState.vel);
    this.yaw = this.savedState.yaw;
    this.pitch = this.savedState.pitch;
    return true;
  }

  requestJump() {
    this.jumpBufferTimer = 0.10; // 100 ms jump buffer
  }

  applyMouseLook(dx, dy, sensitivity = 2.0) {
    // Misma escala de radianes por cuenta de ratón que CS:GO (m_yaw 0.022)
    const sensRad = sensitivity * 0.022 * (Math.PI / 180);
    this.yaw -= dx * sensRad;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sensRad,
      -Math.PI * 0.49,
      Math.PI * 0.49
    );
  }

  hasMovementInput() {
    return (
      this.keys.forward ||
      this.keys.backward ||
      this.keys.left ||
      this.keys.right ||
      this.jumpBufferTimer > 0
    );
  }

  getSpeedUnits() {
    return Math.hypot(this.velocity.x, this.velocity.z) * UNIT_SCALE;
  }

  getBaseSpeedUnits() {
    return BASE_SPEED * UNIT_SCALE;
  }

  step(dt, levelData, rollEnabled = true) {
    if (!levelData) return;

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Interpolar agachado (Crouch / Crouch-Jump)
    const targetCrouch = this.keys.crouch ? 1 : 0;
    this.crouchAmount = THREE.MathUtils.lerp(this.crouchAmount, targetCrouch, Math.min(1, dt * 16));
    this.isCrouching = this.crouchAmount > 0.45;
    const currentHeight = THREE.MathUtils.lerp(this.standHeight, this.crouchHeight, this.crouchAmount);
    this.eyeHeight = currentHeight - 0.13;

    // Modo Noclip (Consola Dev)
    if (this.noclip) {
      this._stepNoclip(dt);
      return;
    }

    // Sub-stepping fijo a 120 Hz para cero fallos en rampas de Surf
    const fixedStep = 1 / 120;
    let remaining = Math.min(dt, 0.05);
    while (remaining > 0.00001) {
      const subDt = Math.min(remaining, fixedStep);
      this._physicsSubStep(subDt, levelData, currentHeight);
      remaining -= subDt;
    }

    // Inclinación dinámica de cámara (Camera Roll) en Air-Strafe y Surf
    const moveRight = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    let targetRoll = 0;
    if (rollEnabled) {
      if (this.isSurfing) {
        // Inclinar suavemente siguiendo la normal lateral de la rampa
        this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const sideSlope = this.surfNormal.dot(this._right);
        targetRoll = THREE.MathUtils.clamp(-sideSlope * 0.095, -0.085, 0.085);
      } else if (!this.grounded && moveRight !== 0) {
        targetRoll = -moveRight * 0.042;
      }
    }
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 10));

    // Sonidos de pasos en suelo
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && horizSpeed > 1.2) {
      this.stepSoundDist += horizSpeed * dt;
      if (this.stepSoundDist > 2.35) {
        this.stepSoundDist = 0;
        this.sound?.playFootstep(this.groundSurface);
      }
    }

    this.sound?.updateMovementAudio(horizSpeed * UNIT_SCALE, this.isSurfing);
    this._checkTriggers(levelData, currentHeight);
  }

  _stepNoclip(dt) {
    const moveF = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
    const moveR = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);

    const lookDir = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    const rightDir = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this.velocity.set(0, 0, 0);
    this.velocity.addScaledVector(lookDir, moveF * 18);
    this.velocity.addScaledVector(rightDir, moveR * 18);
    this.position.addScaledVector(this.velocity, dt);
    this.grounded = false;
    this.isSurfing = false;
  }

  _physicsSubStep(dt, levelData, currentHeight) {
    const moveF = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
    const moveR = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);

    this._forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this._wishDir
      .set(0, 0, 0)
      .addScaledVector(this._forward, moveF)
      .addScaledVector(this._right, moveR);

    const wishMag = this._wishDir.length();
    if (wishMag > 0.001) {
      this._wishDir.divideScalar(wishMag);
    }

    const maxGroundSpeed = this.isCrouching ? BASE_SPEED * 0.52 : BASE_SPEED;
    const gravity = this.gravityUnits / UNIT_SCALE;

    // 1. Evaluar salto con Jump Buffer (100 ms)
    if (this.grounded && this.jumpBufferTimer > 0) {
      this._executeJump();
    }

    // 2. Aplicar fricción y aceleración según estado (Suelo vs Aire/Surf)
    if (this.grounded && !this.isSurfing) {
      this.timeSinceLanded += dt;
      if (this.timeSinceLanded > 0.16) {
        this.bhopCombo = 0;
      }
      this._applyGroundFriction(dt);
      this._accelerate(this._wishDir, maxGroundSpeed, GROUND_ACCELERATE, dt);
    } else {
      // Air-Strafing y Surf (sin fricción de suelo + proyección vectorial CS:GO)
      this._airAccelerate(this._wishDir, AIR_WISH_CAP, AIR_ACCELERATE, dt);
      this.velocity.y -= gravity * dt;
    }

    // Limitar velocidad máxima horizontal (220% en Surf, caída gradual fuera de rampa)
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > SURF_MAX_SPEED) {
      const scale = SURF_MAX_SPEED / horizSpeed;
      this.velocity.x *= scale;
      this.velocity.z *= scale;
    }

    // 3. Integrar desplazamiento
    this.position.addScaledVector(this.velocity, dt);

    // 4. Resolver colisiones continuas contra OBBs del nivel
    const wasGrounded = this.grounded;
    this.grounded = false;
    this.isSurfing = false;

    this._resolveWorldCollisions(levelData, currentHeight);

    if (this.grounded && !wasGrounded) {
      this.timeSinceLanded = 0;
      this.sound?.playFootstep(this.groundSurface);
    }
  }

  _executeJump() {
    const isChained = this.timeSinceLanded < 0.16;
    if (isChained) {
      this.bhopCombo++;
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      // Tope controlado de Bunny Hop al 135%
      if (horizSpeed > BHOP_MAX_SPEED) {
        const scale = BHOP_MAX_SPEED / horizSpeed;
        this.velocity.x *= scale;
        this.velocity.z *= scale;
      }
      if (this.onBhopPulse) this.onBhopPulse(this.bhopCombo);
    } else {
      this.bhopCombo = 0;
    }

    this.velocity.y = JUMP_IMPULSE;
    this.grounded = false;
    this.isSurfing = false;
    this.jumpBufferTimer = 0;
    this.sound?.playJump(this.bhopCombo);
  }

  _applyGroundFriction(dt) {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed < 0.001) {
      this.velocity.x = 0;
      this.velocity.z = 0;
      return;
    }

    const control = speed < STOP_SPEED ? STOP_SPEED : speed;
    const drop = control * GROUND_FRICTION * dt;
    const newSpeed = Math.max(0, speed - drop);
    const ratio = newSpeed / speed;

    this.velocity.x *= ratio;
    this.velocity.z *= ratio;
  }

  _accelerate(wishDir, wishSpeed, accel, dt) {
    const currentSpeed = this.velocity.x * wishDir.x + this.velocity.z * wishDir.z;
    const addSpeed = wishSpeed - currentSpeed;
    if (addSpeed <= 0) return;

    let accelSpeed = accel * wishSpeed * dt;
    if (accelSpeed > addSpeed) accelSpeed = addSpeed;

    this.velocity.x += accelSpeed * wishDir.x;
    this.velocity.z += accelSpeed * wishDir.z;
  }

  _airAccelerate(wishDir, wishSpeedCap, accel, dt) {
    const currentSpeed = this.velocity.x * wishDir.x + this.velocity.z * wishDir.z;
    const addSpeed = wishSpeedCap - currentSpeed;
    if (addSpeed <= 0) return;

    let accelSpeed = accel * wishSpeedCap * dt;
    if (accelSpeed > addSpeed) accelSpeed = addSpeed;

    this.velocity.x += accelSpeed * wishDir.x;
    this.velocity.z += accelSpeed * wishDir.z;
  }

  _clipVelocity(normal) {
    const backoff = this.velocity.dot(normal);
    if (backoff < 0) {
      this.velocity.addScaledVector(normal, -backoff);
    }
  }

  _resolveWorldCollisions(levelData, currentHeight) {
    // Muestreo de dos esferas (pies + torso) sobre la cápsula de Irene para rampas suaves
    const radii = [this.playerRadius, this.playerRadius * 0.92];
    const offsetsY = [this.playerRadius, currentHeight - this.playerRadius];

    for (let c = 0; c < levelData.colliders.length; c++) {
      const box = levelData.colliders[c];
      if (box.active === false) continue;

      for (let s = 0; s < 2; s++) {
        const radius = radii[s];
        this._centerPos.set(this.position.x, this.position.y + offsetsY[s], this.position.z);

        // Pasar centro de esfera al espacio local del OBB
        this._localPos.subVectors(this._centerPos, box.center).applyQuaternion(box.invQuaternion);

        // Punto más cercano dentro de la caja
        this._closestLocal.set(
          THREE.MathUtils.clamp(this._localPos.x, -box.halfExtents.x, box.halfExtents.x),
          THREE.MathUtils.clamp(this._localPos.y, -box.halfExtents.y, box.halfExtents.y),
          THREE.MathUtils.clamp(this._localPos.z, -box.halfExtents.z, box.halfExtents.z)
        );

        this._localDelta.subVectors(this._localPos, this._closestLocal);
        const distSq = this._localDelta.lengthSq();

        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.00001) {
            this._worldNormal.copy(this._localDelta).divideScalar(dist).applyQuaternion(box.quaternion);
          } else {
            this._worldNormal.set(0, 1, 0).applyQuaternion(box.quaternion);
          }

          const penetration = radius - dist;
          this.position.addScaledVector(this._worldNormal, penetration);

          // Clasificar superficie según ángulo de inclinación
          if (this._worldNormal.y > 0.707) {
            // Suelo caminable (< 45°)
            this.grounded = true;
            this.groundNormal.copy(this._worldNormal);
            this.groundSurface = box.surface || 'concrete';
            if (box.onStep) box.onStep();
            this._clipVelocity(this._worldNormal);
          } else if (this._worldNormal.y >= 0.25) {
            // Rampa de Surf (45° a 75.5°) -> fricción cero y deslizamiento continuo
            this.isSurfing = true;
            this.surfNormal.copy(this._worldNormal);
            this._clipVelocity(this._worldNormal);
          } else {
            // Pared o techo
            this._clipVelocity(this._worldNormal);
          }
        }
      }
    }
  }

  _checkTriggers(levelData, currentHeight) {
    const playerMidY = this.position.y + currentHeight * 0.5;

    // 1. Caída al abismo
    if (this.position.y < levelData.fallY) {
      if (this.godMode) {
        this.position.y = levelData.fallY + 2;
        this.velocity.y = 14;
      } else if (this.onPlayerFall) {
        this.onPlayerFall();
        return;
      }
    }

    // 2. Placas de Impulso (Nivel 2)
    if (levelData.jumpPads) {
      for (const pad of levelData.jumpPads) {
        const dx = this.position.x - pad.position.x;
        const dz = this.position.z - pad.position.z;
        const dy = Math.abs(this.position.y - pad.position.y);
        if (dx * dx + dz * dz < pad.radius * pad.radius && dy < 1.2) {
          if (pad.cooldown <= 0) {
            pad.cooldown = 0.35;
            this.velocity.copy(pad.impulse);
            this.grounded = false;
            this.isSurfing = false;
            this.sound?.playJumpPad();
          }
        }
      }
    }

    // 3. Péndulos Oxidados (Nivel 3)
    if (levelData.pendulums && !this.godMode) {
      for (const pend of levelData.pendulums) {
        const bobPos = pend.bobWorldPos;
        const dx = this.position.x - bobPos.x;
        const dy = playerMidY - bobPos.y;
        const dz = this.position.z - bobPos.z;
        if (dx * dx + dy * dy + dz * dz < pend.hitRadius * pend.hitRadius) {
          if (pend.hitCooldown <= 0) {
            pend.hitCooldown = 0.8;
            const pushDir = new THREE.Vector3(dx, 0.45, dz).normalize();
            this.velocity.copy(pushDir.multiplyScalar(14));
            this.grounded = false;
            if (this.onPlayerHit) this.onPlayerHit();
          }
        }
      }
    }

    // 4. Reliquias Solares
    if (levelData.relics) {
      for (const relic of levelData.relics) {
        if (relic.collected) continue;
        const dx = this.position.x - relic.position.x;
        const dy = playerMidY - relic.position.y;
        const dz = this.position.z - relic.position.z;
        if (dx * dx + dy * dy + dz * dz < 1.75 * 1.75) {
          relic.collected = true;
          relic.mesh.visible = false;
          if (this.onRelicCollected) this.onRelicCollected(relic);
        }
      }
    }

    // 5. Proximidad a la Válvula Roja Secreta (Nivel 2)
    if (levelData.valve && this.onNearValve) {
      const dValve = this.position.distanceTo(levelData.valve.position);
      this.onNearValve(dValve < 2.6 && !levelData.valve.activated);
    } else if (this.onNearValve) {
      this.onNearValve(false);
    }

    // 6. Monolito de Meta
    if (levelData.finishPos) {
      const dx = Math.abs(this.position.x - levelData.finishPos.x);
      const dy = Math.abs(playerMidY - levelData.finishPos.y);
      const dz = Math.abs(this.position.z - levelData.finishPos.z);
      if (dx < 2.4 && dy < 3.0 && dz < 2.4) {
        if (this.onLevelComplete) this.onLevelComplete();
      }
    }
  }
}