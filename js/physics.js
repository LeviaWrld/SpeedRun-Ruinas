import * as THREE from 'three';

export const UNIT_SCALE = 32; // 1 metro 3D = 32 unidades Source (u/s)
const BASE_SPEED = 250 / UNIT_SCALE; // 7.8125 m/s = 250 u/s
const BHOP_MAX_SPEED = BASE_SPEED * 1.35; // 135% (~338 u/s)
const SURF_MAX_SPEED = BASE_SPEED * 2.25; // 225% (~562 u/s) en rampa
const SURF_LAUNCH_MAX_SPEED = BASE_SPEED * 2.48; // 248% (~620 u/s) pico al salir disparado
const AIR_WISH_CAP = 30 / UNIT_SCALE; // Límite clásico Source en el aire (30 u/s)
const AIR_ACCELERATE = 120;
const GROUND_ACCELERATE = 14;
const GROUND_FRICTION = 6.2;
const STOP_SPEED = 100 / UNIT_SCALE;
const JUMP_IMPULSE = 9.05;

// Parámetros de Surf y Ergonomía
const COYOTE_TIME = 0.11;
const SURF_COYOTE_TIME = 0.12;
const STEP_UP_MAX = 0.22;
const SURF_SLOPE_ACCEL = 11.5;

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
    this.lastSurfNormal = new THREE.Vector3(0, 1, 0);
    this.groundSurface = 'concrete';

    // Bunny Hop, Coyote Time y Buffering
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
    this.timeSinceLanded = 999;
    this.bhopCombo = 0;
    this.stepSoundDist = 0;

    // Estado acumulado de Surf para lanzamiento limpio al salir de la rampa
    this.surfTime = 0;
    this.surfPeakSpeed = 0;
    this.surfCoyoteTimer = 0;
    this.surfLaunchCooldown = 0;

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
    this._boxUp = new THREE.Vector3();
    this._surfTangent = new THREE.Vector3();
    this._surfUpSlope = new THREE.Vector3();
    this._tempVec = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);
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
    this.coyoteTimer = 0;
    this.surfTime = 0;
    this.surfPeakSpeed = 0;
    this.surfCoyoteTimer = 0;
    this.surfLaunchCooldown = 0;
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
    this.surfTime = 0;
    this.surfPeakSpeed = 0;
    this.surfLaunchCooldown = 0;
    return true;
  }

  requestJump() {
    this.jumpBufferTimer = 0.11; // 110 ms jump buffer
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
    if (this.surfLaunchCooldown > 0) {
      this.surfLaunchCooldown = Math.max(0, this.surfLaunchCooldown - dt);
    }

    // Interpolar agachado con comprobación de techo al levantarse
    let targetCrouch = this.keys.crouch ? 1 : 0;
    if (targetCrouch === 0 && this.crouchAmount > 0.1 && !this._canStandUp(levelData)) {
      targetCrouch = 1;
    }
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
        this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const sideSlope = this.surfNormal.dot(this._right);
        targetRoll = THREE.MathUtils.clamp(-sideSlope * 0.105, -0.095, 0.095);
      } else if (!this.grounded && moveRight !== 0) {
        targetRoll = -moveRight * 0.042;
      }
    }
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 10));

    // Sonidos de pasos en suelo
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && !this.isSurfing && horizSpeed > 1.2) {
      this.stepSoundDist += horizSpeed * dt;
      if (this.stepSoundDist > 2.35) {
        this.stepSoundDist = 0;
        this.sound?.playFootstep(this.groundSurface);
      }
    }

    this.sound?.updateMovementAudio(horizSpeed * UNIT_SCALE, this.isSurfing);
    this._checkTriggers(levelData, currentHeight);
  }

  _canStandUp(levelData) {
    const checkRadius = this.playerRadius * 0.85;
    this._centerPos.set(
      this.position.x,
      this.position.y + this.standHeight - checkRadius,
      this.position.z
    );

    for (let c = 0; c < levelData.colliders.length; c++) {
      const box = levelData.colliders[c];
      if (box.active === false) continue;

      this._localPos.subVectors(this._centerPos, box.center).applyQuaternion(box.invQuaternion);
      this._closestLocal.set(
        THREE.MathUtils.clamp(this._localPos.x, -box.halfExtents.x, box.halfExtents.x),
        THREE.MathUtils.clamp(this._localPos.y, -box.halfExtents.y, box.halfExtents.y),
        THREE.MathUtils.clamp(this._localPos.z, -box.halfExtents.z, box.halfExtents.z)
      );
      this._localDelta.subVectors(this._localPos, this._closestLocal);
      if (this._localDelta.lengthSq() < checkRadius * checkRadius) {
        return false;
      }
    }
    return true;
  }

  _stepNoclip(dt) {
    const moveF = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);
    const moveR = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);

    this._forward.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this.velocity.set(0, 0, 0);
    this.velocity.addScaledVector(this._forward, moveF * 18);
    this.velocity.addScaledVector(this._right, moveR * 18);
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

    // Actualizar temporizadores Coyote
    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.isSurfing) {
      this.surfCoyoteTimer = SURF_COYOTE_TIME;
    } else if (this.surfCoyoteTimer > 0) {
      this.surfCoyoteTimer = Math.max(0, this.surfCoyoteTimer - dt);
    }

    // 1. Evaluar salto: normal (con Coyote Time) o lanzamiento manual desde rampa de Surf
    if (this.jumpBufferTimer > 0) {
      if (this.grounded || this.coyoteTimer > 0) {
        this._executeJump();
      } else if (
        (this.isSurfing || this.surfCoyoteTimer > 0) &&
        this.surfTime > 0.08 &&
        this.surfLaunchCooldown <= 0
      ) {
        this._executeSurfLaunch(true);
      }
    }

    // 2. Aplicar fricción y aceleración según estado (Suelo / Surf / Aire)
    if (this.grounded && !this.isSurfing) {
      this.timeSinceLanded += dt;
      if (this.timeSinceLanded > 0.16) {
        this.bhopCombo = 0;
      }
      this._applyGroundFriction(dt);
      this._accelerate(this._wishDir, maxGroundSpeed, GROUND_ACCELERATE, dt);
    } else if (this.isSurfing) {
      this._applySurfPhysics(dt, gravity);
    } else {
      // Air-Strafing clásico Source (sin fricción de suelo)
      this._airAccelerate(this._wishDir, AIR_WISH_CAP, AIR_ACCELERATE, dt);
      this.velocity.y -= gravity * dt;
    }

    // Limitar velocidad máxima horizontal (más permisiva en vuelo tras Surf Launch)
    const maxAllowedSpeed = this.isSurfing ? SURF_MAX_SPEED : SURF_LAUNCH_MAX_SPEED;
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > maxAllowedSpeed) {
      const scale = maxAllowedSpeed / horizSpeed;
      this.velocity.x *= scale;
      this.velocity.z *= scale;
    }

    // 3. Integrar desplazamiento
    const prevVelY = this.velocity.y;
    this.position.addScaledVector(this.velocity, dt);

    // 4. Resolver colisiones continuas contra OBBs del nivel
    const wasGrounded = this.grounded;
    const wasSurfing = this.isSurfing;
    this.grounded = false;
    this.isSurfing = false;

    this._resolveWorldCollisions(levelData, currentHeight);

    // Prioridad absoluta al suelo plano: si pisa suelo caminable, nunca entra en surf
    if (this.grounded) {
      this.isSurfing = false;
    }

    // 5. Seguimiento de estado Surf y lanzamiento automático al abandonar la rampa
    if (this.isSurfing) {
      this.surfTime += dt;
      this.lastSurfNormal.copy(this.surfNormal);
      const currentHoriz = Math.hypot(this.velocity.x, this.velocity.z);
      if (currentHoriz > this.surfPeakSpeed) {
        this.surfPeakSpeed = currentHoriz;
      }
    } else if (wasSurfing && !this.grounded && this.surfTime > 0.12 && this.surfLaunchCooldown <= 0) {
      // Acaba de salir del borde de la rampa: convertir momento acumulado en lanzamiento
      this._executeSurfLaunch(false);
    } else if (this.grounded) {
      this.surfTime = 0;
      this.surfPeakSpeed = 0;
    }

    if (this.grounded && !wasGrounded) {
      this.timeSinceLanded = 0;
      if (prevVelY < -2.4) {
        this.sound?.playFootstep(this.groundSurface);
      }
    }
  }

  _applySurfPhysics(dt, gravity) {
    // 1. Air-strafe completo sobre la rampa (permite acelerar girando cámara + A/D)
    this._airAccelerate(this._wishDir, AIR_WISH_CAP * 1.35, AIR_ACCELERATE * 1.15, dt);

    // 2. Tangente horizontal de avance a lo largo de la rampa (perpendicular a la normal)
    this._surfTangent.crossVectors(this._worldUp, this.surfNormal);
    if (this._surfTangent.lengthSq() > 0.0001) {
      this._surfTangent.normalize();

      // Alinear la tangente con la dirección de mirada/velocidad del jugador
      const refX = Math.hypot(this.velocity.x, this.velocity.z) > 1.5 ? this.velocity.x : this._forward.x;
      const refZ = Math.hypot(this.velocity.x, this.velocity.z) > 1.5 ? this.velocity.z : this._forward.z;
      if (this._surfTangent.x * refX + this._surfTangent.z * refZ < 0) {
        this._surfTangent.negate();
      }

      // Transferencia de energía gravitacional hacia adelante al deslizarse por la pendiente
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (horizSpeed < SURF_MAX_SPEED) {
        // Bajar mirando ligeramente hacia abajo o presionar strafe hacia la rampa acelera más
        const diveBonus = THREE.MathUtils.clamp(-this.pitch * 0.65, -0.2, 0.55);
        const intoRamp = Math.max(0, -this._wishDir.dot(this.surfNormal));
        const accel = SURF_SLOPE_ACCEL * (1 + diveBonus + intoRamp * 0.55);
        this.velocity.addScaledVector(this._surfTangent, accel * dt);
      }
    }

    // 3. Tallado vertical sobre la rampa usando el Pitch de la cámara
    // Vector que apunta hacia arriba a lo largo del plano inclinado
    this._surfUpSlope.copy(this._worldUp).addScaledVector(this.surfNormal, -this.surfNormal.y);
    if (this._surfUpSlope.lengthSq() > 0.0001) {
      this._surfUpSlope.normalize();
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      const speedFactor = THREE.MathUtils.clamp(horizSpeed / BASE_SPEED, 0.4, 2.2);

      // Si el jugador mira hacia arriba en la rampa, convierte inercia en subida por la cara
      if (this.pitch > 0.05) {
        const climbAccel = Math.min(this.pitch, 0.75) * 14.5 * speedFactor;
        this.velocity.addScaledVector(this._surfUpSlope, climbAccel * dt);
      }
    }

    // 4. Gravedad reducida sobre la rampa para evitar caer como piedra antes del borde
    this.velocity.y -= gravity * 0.62 * dt;

    // Suavizar la velocidad de caída si ya lleva buena velocidad horizontal
    const currentHoriz = Math.hypot(this.velocity.x, this.velocity.z);
    if (currentHoriz > BASE_SPEED * 0.9 && this.velocity.y < -3.2) {
      this.velocity.y = THREE.MathUtils.lerp(this.velocity.y, -3.2, Math.min(1, dt * 8));
    }
  }

  _executeSurfLaunch(isManualJump) {
    const currentHoriz = Math.hypot(this.velocity.x, this.velocity.z);
    const effectiveSpeed = Math.max(currentHoriz, this.surfPeakSpeed * 0.94);

    // Solo lanzar si realmente llevaba velocidad de surf
    if (effectiveSpeed < BASE_SPEED * 0.55) {
      this.surfTime = 0;
      this.surfPeakSpeed = 0;
      return;
    }

    const speedRatio = THREE.MathUtils.clamp(
      (effectiveSpeed - BASE_SPEED * 0.55) / (SURF_MAX_SPEED - BASE_SPEED * 0.55),
      0,
      1
    );

    // 1. Dirección horizontal de disparo: mezcla entre velocidad actual y hacia donde mira
    let dirX = this.velocity.x;
    let dirZ = this.velocity.z;
    if (currentHoriz > 0.5) {
      dirX /= currentHoriz;
      dirZ /= currentHoriz;
      // Girar ligeramente hacia la mirada para un control aéreo más intuitivo
      dirX = dirX * 0.78 + this._forward.x * 0.22;
      dirZ = dirZ * 0.78 + this._forward.z * 0.22;
      const len = Math.hypot(dirX, dirZ) || 1;
      dirX /= len;
      dirZ /= len;
    } else {
      dirX = this._forward.x;
      dirZ = this._forward.z;
    }

    // 2. Empuje horizontal de salida proporcional al momento acumulado
    const boostMultiplier = 1.12 + speedRatio * 0.14 + (isManualJump ? 0.05 : 0);
    const targetHorizSpeed = Math.min(effectiveSpeed * boostMultiplier, SURF_LAUNCH_MAX_SPEED);
    this.velocity.x = dirX * targetHorizSpeed;
    this.velocity.z = dirZ * targetHorizSpeed;

    // 3. Separación lateral sutil de la rampa si fue salto manual
    if (isManualJump) {
      this.velocity.x += this.lastSurfNormal.x * 2.2;
      this.velocity.z += this.lastSurfNormal.z * 2.2;
    }

    // 4. Impulso vertical potente modulado por velocidad acumulada y ángulo de cámara (pitch)
    const pitchFactor = THREE.MathUtils.clamp(this.pitch, -0.35, 0.75);
    const baseLift = 6.2 + speedRatio * 5.2 + (isManualJump ? 1.4 : 0);
    const pitchLift = pitchFactor * 5.2;
    const finalUp = THREE.MathUtils.clamp(baseLift + pitchLift, 5.2, 13.8);

    this.velocity.y = Math.max(this.velocity.y, finalUp);

    // Limpiar estado de surf y evitar doble disparo
    this.isSurfing = false;
    this.grounded = false;
    this.jumpBufferTimer = 0;
    this.surfCoyoteTimer = 0;
    this.surfTime = 0;
    this.surfPeakSpeed = 0;
    this.surfLaunchCooldown = 0.26;

    const audioTier = Math.max(1, Math.round(speedRatio * 3));
    this.sound?.playJump(audioTier);
  }

  _executeJump() {
    const isChained = this.timeSinceLanded < 0.16;
    if (isChained) {
      this.bhopCombo++;
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      // Tope suave en Bunny Hop normal sin matar de golpe el momento traído de un Surf
      if (horizSpeed > BHOP_MAX_SPEED && this.surfLaunchCooldown <= 0) {
        const dampedSpeed = THREE.MathUtils.lerp(horizSpeed, BHOP_MAX_SPEED, 0.45);
        const scale = dampedSpeed / horizSpeed;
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
    this.coyoteTimer = 0;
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
    // Dos esferas (pies + torso) sobre la cápsula de Irene
    const radii = [this.playerRadius, this.playerRadius * 0.92];
    const offsetsY = [this.playerRadius, currentHeight - this.playerRadius];

    // 2 pasadas de resolución para evitar trabas en esquinas o uniones entre bloques
    for (let iter = 0; iter < 2; iter++) {
      for (let c = 0; c < levelData.colliders.length; c++) {
        const box = levelData.colliders[c];
        if (box.active === false) continue;

        // Orientación real de la cara superior del bloque (distingue rampa real de caja plana)
        this._boxUp.set(0, 1, 0).applyQuaternion(box.quaternion);
        const isTiltedSurfRamp = this._boxUp.y >= 0.25 && this._boxUp.y <= 0.707;
        const isFlatWalkableBox = this._boxUp.y > 0.707;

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
            let penetration = 0;

            if (distSq > 0.0000001) {
              const dist = Math.sqrt(distSq);
              this._worldNormal.copy(this._localDelta).divideScalar(dist).applyQuaternion(box.quaternion);
              penetration = radius - dist;
            } else {
              // El centro quedó dentro del OBB: expulsar por el eje de mínima penetración
              const dx = box.halfExtents.x - Math.abs(this._localPos.x);
              const dy = box.halfExtents.y - Math.abs(this._localPos.y);
              const dz = box.halfExtents.z - Math.abs(this._localPos.z);

              if (dy <= dx && dy <= dz) {
                this._worldNormal.set(0, this._localPos.y >= 0 ? 1 : -1, 0).applyQuaternion(box.quaternion);
                penetration = dy + radius;
              } else if (dx <= dz) {
                this._worldNormal.set(this._localPos.x >= 0 ? 1 : -1, 0, 0).applyQuaternion(box.quaternion);
                penetration = dx + radius;
              } else {
                this._worldNormal.set(0, 0, this._localPos.z >= 0 ? 1 : -1).applyQuaternion(box.quaternion);
                penetration = dz + radius;
              }
            }

            // Paso suave sobre bordes/escalones pequeños en plataformas planas (evita trabas)
            if (
              s === 0 &&
              isFlatWalkableBox &&
              this._worldNormal.y > 0.15 &&
              this._worldNormal.y <= 0.707
            ) {
              const boxTopY = box.center.y + box.halfExtents.y;
              const stepHeight = boxTopY - this.position.y;
              if (stepHeight > 0 && stepHeight <= STEP_UP_MAX && this.velocity.y <= 2.5) {
                this.position.y = boxTopY + 0.001;
                this.grounded = true;
                this.groundNormal.set(0, 1, 0);
                this.groundSurface = box.surface || 'concrete';
                if (box.onStep) box.onStep();
                if (this.velocity.y < 0) this.velocity.y = 0;
                continue;
              }
            }

            this.position.addScaledVector(this._worldNormal, penetration);

            // Clasificar superficie evitando falsos "surf" en bordes de cajas planas
            if (this._worldNormal.y > 0.707) {
              // Suelo caminable (< 45°)
              this.grounded = true;
              this.groundNormal.copy(this._worldNormal);
              this.groundSurface = box.surface || 'concrete';
              if (box.onStep) box.onStep();
              this._clipVelocity(this._worldNormal);
            } else if (
              isTiltedSurfRamp &&
              this._worldNormal.y >= 0.25 &&
              this._localDelta.y >= -0.05
            ) {
              // Rampa de Surf real (45° a 75.5°): usar la normal limpia de la rampa
              this.isSurfing = true;
              this.surfNormal.copy(this._boxUp);
              this._clipVelocity(this.surfNormal);
            } else {
              // Pared, techo o borde vertical de plataforma plana
              this._clipVelocity(this._worldNormal);
            }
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
            this.surfTime = 0;
            this.surfPeakSpeed = 0;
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
            this._tempVec.set(dx, 0.45, dz).normalize().multiplyScalar(14);
            this.velocity.copy(this._tempVec);
            this.grounded = false;
            this.isSurfing = false;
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