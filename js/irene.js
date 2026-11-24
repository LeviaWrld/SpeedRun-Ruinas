import * as THREE from 'three';

export class IreneCharacter {
  constructor(scene, renderer, textureBank, soundEngine) {
    this.scene = scene;
    this.renderer = renderer;
    this.mats = textureBank.materials;
    this.sound = soundEngine;

    this.isThirdPerson = false;

    // Estado de animación del cuchillo mariposa
    this.knifeState = 'idle'; // 'idle' | 'quickFlip' | 'zenLoop' | 'quickDraw' | 'flourish'
    this.knifeTimer = 0;
    this.holdingInspect = false;
    this.lastClickStage = -1;

    // Inercia y balanceo del viewmodel
    this.swayPos = new THREE.Vector2();
    this.bobTimer = 0;
    this.landDip = 0;
    this.wasGrounded = true;

    this._buildThirdPersonModel();
    this._buildFirstPersonViewmodel();
  }

  _buildThirdPersonModel() {
    this.thirdPersonGroup = new THREE.Group();
    this.thirdPersonGroup.visible = false;

    // Pelvis y Pantalones Cargo Crema
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.22), this.mats.pants);
    pelvis.position.y = 0.92;
    pelvis.castShadow = true;
    this.thirdPersonGroup.add(pelvis);

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.1, 0.88, 0);
    const lThigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 6, 12), this.mats.pants);
    lThigh.position.y = -0.2;
    lThigh.castShadow = true;
    const lShin = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 6, 12), this.mats.pants);
    lShin.position.y = -0.56;
    lShin.castShadow = true;
    const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.24), this.mats.gloves);
    lBoot.position.set(0, -0.81, 0.04);
    lBoot.castShadow = true;
    this.leftLeg.add(lThigh, lShin, lBoot);
    this.thirdPersonGroup.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.1, 0.88, 0);
    const rThigh = lThigh.clone();
    const rShin = lShin.clone();
    const rBoot = lBoot.clone();
    this.rightLeg.add(rThigh, rShin, rBoot);
    this.thirdPersonGroup.add(this.rightLeg);

    // Torso y Saco Post-Apocalíptico
    this.torso = new THREE.Group();
    this.torso.position.y = 0.98;

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 8, 16), this.mats.coat);
    chest.position.y = 0.26;
    chest.scale.set(1.08, 1.0, 0.78);
    chest.castShadow = true;
    this.torso.add(chest);

    // Faldón del saco
    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, 0.42, 14, 1, true),
      this.mats.coat
    );
    coatSkirt.position.y = -0.06;
    coatSkirt.castShadow = true;
    this.torso.add(coatSkirt);

    // Cuello y Cabeza de Irene
    this.head = new THREE.Group();
    this.head.position.set(0, 0.56, 0.01);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 10), this.mats.skin);
    neck.position.y = -0.02;
    this.head.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 20), this.mats.skin);
    skull.scale.set(0.92, 1.08, 0.98);
    skull.position.y = 0.1;
    skull.castShadow = true;
    this.head.add(skull);

    // Ojos celestes expresivos
    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#5ec8ff',
      emissive: '#1e5b7a',
      emissiveIntensity: 0.35,
      roughness: 0.15
    });
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), eyeMat);
    leftEye.position.set(-0.04, 0.11, 0.098);
    const rightEye = leftEye.clone();
    rightEye.position.x = 0.04;
    this.head.add(leftEye, rightEye);

    // Cabello corto rubio (casquete + mechones laterales y flequillo)
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.126, 20, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
      this.mats.hair
    );
    hairCrown.position.set(0, 0.115, -0.012);
    hairCrown.rotation.x = -0.18;
    hairCrown.castShadow = true;
    this.head.add(hairCrown);

    const hairBack = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.22, 14), this.mats.hair);
    hairBack.position.set(0, 0.04, -0.08);
    hairBack.rotation.x = 0.22;
    this.head.add(hairBack);

    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.06), this.mats.hair);
    bangs.position.set(0, 0.17, 0.085);
    bangs.rotation.x = 0.35;
    this.head.add(bangs);

    this.torso.add(this.head);

    // Brazo Izquierdo
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.22, 0.44, 0);
    const lSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.42, 6, 10), this.mats.coat);
    lSleeve.position.y = -0.22;
    lSleeve.castShadow = true;
    const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.085), this.mats.gloves);
    lGlove.position.y = -0.48;
    this.leftArm.add(lSleeve, lGlove);
    this.torso.add(this.leftArm);

    // Brazo Derecho + Cuchillo Mariposa en 3.ª persona
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.22, 0.44, 0);
    const rSleeve = lSleeve.clone();
    const rGlove = lGlove.clone();
    this.tpKnife = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.22, 0.03), this.mats.knife);
    this.tpKnife.position.set(0, -0.52, 0.08);
    this.tpKnife.rotation.x = Math.PI * 0.35;
    this.rightArm.add(rSleeve, rGlove, this.tpKnife);
    this.torso.add(this.rightArm);

    this.thirdPersonGroup.add(this.torso);
    this.scene.add(this.thirdPersonGroup);
  }

  _buildFirstPersonViewmodel() {
    this.vmScene = new THREE.Scene();
    this.vmCamera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.05, 10);

    // Iluminación dedicada de hora dorada para las manos y el acero
    const vmHemi = new THREE.HemisphereLight('#ffd89c', '#3c2212', 1.25);
    const vmSun = new THREE.DirectionalLight('#ff9d42', 2.8);
    vmSun.position.set(-2.5, 2.2, -3.0);
    const vmRim = new THREE.DirectionalLight('#ffe0b2', 1.1);
    vmRim.position.set(2.0, 1.0, 1.5);
    this.vmScene.add(vmHemi, vmSun, vmRim);

    this.vmRoot = new THREE.Group();
    this.vmScene.add(this.vmRoot);

    // --- MANO IZQUIERDA (Guardia de Parkour) ---
    this.vmLeftHand = new THREE.Group();
    this.vmLeftHand.position.set(-0.32, -0.27, -0.46);
    this.vmLeftHand.rotation.set(0.25, 0.35, -0.22);

    const lArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.062, 0.42, 14),
      this.mats.coat
    );
    lArmMesh.rotation.x = Math.PI * 0.46;
    lArmMesh.position.set(-0.04, -0.05, 0.21);

    const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.036, 0.11), this.mats.gloves);
    lPalm.position.set(0, 0, 0);

    // Dedos articulados con mitones (piel visible en las puntas)
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.038, 4, 8), this.mats.skin);
      finger.rotation.x = Math.PI * 0.38;
      finger.position.set(-0.03 + i * 0.02, -0.008, -0.068);
      this.vmLeftHand.add(finger);
    }
    const lThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.036, 4, 8), this.mats.skin);
    lThumb.rotation.set(0.4, 0.2, -0.7);
    lThumb.position.set(0.052, -0.006, -0.025);

    this.vmLeftHand.add(lArmMesh, lPalm, lThumb);
    this.vmRoot.add(this.vmLeftHand);

    // --- MANO DERECHA + CUCHILLO MARIPOSA (3 PIVOTES) ---
    this.vmRightHand = new THREE.Group();
    this.vmRightHand.position.set(0.27, -0.22, -0.42);
    this.vmRightHand.rotation.set(0.12, -0.24, 0.18);

    const rArmMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.064, 0.44, 14),
      this.mats.coat
    );
    rArmMesh.rotation.x = Math.PI * 0.46;
    rArmMesh.position.set(0.05, -0.05, 0.22);

    const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.038, 0.105), this.mats.gloves);

    // Dedos derechos envolviendo el mango seguro
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.034, 4, 8), this.mats.skin);
      f.rotation.z = Math.PI * 0.45;
      f.position.set(-0.038, -0.016, -0.03 + i * 0.02);
      this.vmRightHand.add(f);
    }
    const rThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.035, 4, 8), this.mats.skin);
    rThumb.rotation.set(0.2, -0.3, 0.6);
    rThumb.position.set(-0.045, 0.016, -0.025);

    this.vmRightHand.add(rArmMesh, rPalm, rThumb);

    // Conjunto Balisong (3 pivotes independientes: Hoja, Mango Seguro, Mango de Mordida)
    this.balisongPivot = new THREE.Group();
    this.balisongPivot.position.set(-0.015, 0.025, -0.055);
    this.balisongPivot.rotation.set(-0.35, 0.25, -0.25);

    // 1. Pivote de la Hoja Clip-Point de acero cepillado
    this.bladePivot = new THREE.Group();
    const bladeBody = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, 0.125), this.mats.knife);
    bladeBody.position.z = -0.068;
    const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.034, 4), this.mats.knife);
    bladeTip.rotation.x = -Math.PI * 0.5;
    bladeTip.scale.set(0.22, 1, 1);
    bladeTip.position.set(0, 0.002, -0.145);
    this.bladePivot.add(bladeBody, bladeTip);

    // 2. Pivote Mango Seguro (sostenido en la palma)
    this.safeHandlePivot = new THREE.Group();
    this.safeHandlePivot.position.set(0, 0.008, 0);
    const safeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.015, 0.135), this.mats.knife);
    safeHandle.position.z = 0.068;
    this.safeHandlePivot.add(safeHandle);

    // 3. Pivote Mango de Mordida (gira libremente alrededor del pasador)
    this.biteHandlePivot = new THREE.Group();
    this.biteHandlePivot.position.set(0, -0.008, 0);
    const biteHandle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.015, 0.135), this.mats.gloves);
    biteHandle.position.z = 0.068;
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.02), this.mats.knife);
    latch.position.z = 0.138;
    this.biteHandlePivot.add(biteHandle, latch);

    this.balisongPivot.add(this.bladePivot, this.safeHandlePivot, this.biteHandlePivot);
    this.vmRightHand.add(this.balisongPivot);
    this.vmRoot.add(this.vmRightHand);
  }

  setThirdPerson(enabled) {
    this.isThirdPerson = enabled;
    this.thirdPersonGroup.visible = enabled;
  }

  triggerKnifeInspect(isHolding = false) {
    if (isHolding) {
      this.holdingInspect = true;
      if (this.knifeState !== 'zenLoop') {
        this.knifeState = 'zenLoop';
        this.knifeTimer = 0;
        this.lastClickStage = -1;
      }
      return;
    }

    if (this.knifeState === 'idle' || this.knifeState === 'quickDraw') {
      this.knifeState = 'quickFlip';
      this.knifeTimer = 0;
      this.lastClickStage = -1;
      this.sound?.playKnifeFlip('open');
    }
  }

  releaseKnifeInspect() {
    this.holdingInspect = false;
    if (this.knifeState === 'zenLoop') {
      this.knifeState = 'quickDraw';
      this.knifeTimer = 0;
      this.sound?.playKnifeFlip('close');
    }
  }

  triggerQuickDraw() {
    this.holdingInspect = false;
    this.knifeState = 'quickDraw';
    this.knifeTimer = 0;
    this.lastClickStage = -1;
    this.sound?.playKnifeFlip('open');
  }

  triggerImpulseFlourish() {
    this.holdingInspect = false;
    this.knifeState = 'flourish';
    this.knifeTimer = 0;
    this.lastClickStage = -1;
    this.sound?.playKnifeFlip('open');
  }

  onResize(width, height) {
    this.vmCamera.aspect = width / height;
    this.vmCamera.updateProjectionMatrix();
  }

  _updateKnifeAnimation(dt) {
    this.knifeTimer += dt;

    // Valores objetivo por defecto (abierto y listo)
    let baliRotX = -0.35;
    let baliRotY = 0.25;
    let baliRotZ = -0.25;
    let safeRotX = 0;
    let biteRotX = 0;
    let leftHandLift = 0;

    if (this.knifeState === 'quickFlip') {
      const dur = 1.15;
      const t = Math.min(1, this.knifeTimer / dur);

      if (t < 0.30) {
        // Lanzamiento inicial
        const p = t / 0.30;
        baliRotX = -0.35 - p * Math.PI * 1.1;
        biteRotX = Math.sin(p * Math.PI) * 2.6;
        safeRotX = -Math.sin(p * Math.PI) * 1.4;
      } else if (t < 0.72) {
        // Pase sobre el pulgar
        const p = (t - 0.30) / 0.42;
        if (this.lastClickStage < 1) {
          this.lastClickStage = 1;
          this.sound?.playKnifeFlip('click');
        }
        baliRotX = -0.35 - Math.PI * 1.1 - p * Math.PI * 0.9;
        baliRotZ = -0.25 + Math.sin(p * Math.PI) * 1.35;
        biteRotX = Math.sin(p * Math.PI * 2) * 2.2;
        leftHandLift = Math.sin(p * Math.PI) * 0.045;
      } else {
        // Atrape y cierre metálico
        const p = (t - 0.72) / 0.28;
        if (this.lastClickStage < 2) {
          this.lastClickStage = 2;
          this.sound?.playKnifeFlip('close');
        }
        baliRotX = -0.35 - (1 - p) * 0.35;
        biteRotX = (1 - p) * 1.2;
      }

      if (t >= 1) {
        this.knifeState = 'idle';
        this.knifeTimer = 0;
      }
    } else if (this.knifeState === 'zenLoop') {
      // Molinete continuo mientras mantienes F
      const spin = this.knifeTimer * 9.5;
      const clickBeat = Math.floor(spin / Math.PI);
      if (clickBeat !== this.lastClickStage) {
        this.lastClickStage = clickBeat;
        this.sound?.playKnifeFlip('click');
      }
      baliRotX = -0.35 - spin;
      baliRotZ = -0.25 + Math.sin(spin * 0.5) * 0.85;
      biteRotX = Math.sin(spin) * 2.4;
      safeRotX = -Math.cos(spin) * 1.1;
      leftHandLift = 0.03 + Math.sin(spin * 0.5) * 0.015;
    } else if (this.knifeState === 'quickDraw') {
      const dur = 0.45;
      const t = Math.min(1, this.knifeTimer / dur);
      const ease = 1 - Math.pow(1 - t, 3);
      baliRotX = -0.35 - (1 - ease) * Math.PI * 2;
      biteRotX = (1 - ease) * 2.8;
      if (t >= 1) {
        this.knifeState = 'idle';
      }
    } else if (this.knifeState === 'flourish') {
      // Floreo especial impulse 101
      const dur = 1.65;
      const t = Math.min(1, this.knifeTimer / dur);
      const spin = t * Math.PI * 6;
      const beat = Math.floor(t * 6);
      if (beat !== this.lastClickStage) {
        this.lastClickStage = beat;
        this.sound?.playKnifeFlip(beat === 5 ? 'close' : 'open');
      }
      baliRotX = -0.35 - spin;
      baliRotY = 0.25 + Math.sin(t * Math.PI * 2) * 1.1;
      baliRotZ = -0.25 + Math.cos(t * Math.PI * 3) * 0.9;
      biteRotX = Math.sin(spin) * 2.7;
      safeRotX = -Math.sin(spin) * 2.1;
      leftHandLift = Math.sin(t * Math.PI) * 0.065;
      if (t >= 1) {
        this.knifeState = 'idle';
      }
    } else {
      // Respiración sutil en reposo
      const idleWave = Math.sin(this.bobTimer * 1.6) * 0.025;
      baliRotX += idleWave;
      biteRotX = Math.sin(this.bobTimer * 1.6) * 0.06;
    }

    this.balisongPivot.rotation.set(baliRotX, baliRotY, baliRotZ);
    this.safeHandlePivot.rotation.x = safeRotX;
    this.biteHandlePivot.rotation.x = biteRotX;
    this.vmLeftHand.position.y = -0.27 + leftHandLift;
  }

  update(dt, elapsedTime, playerState, lookDelta = { x: 0, y: 0 }) {
    const speed = playerState.speed || 0;
    const grounded = playerState.grounded ?? true;
    const isSurfing = playerState.isSurfing ?? false;
    const isCrouching = playerState.isCrouching ?? false;
    const cameraRoll = playerState.roll || 0;

    // Detectar aterrizaje para amortiguación física
    if (grounded && !this.wasGrounded) {
      this.landDip = 0.032;
    }
    this.wasGrounded = grounded;
    this.landDip = THREE.MathUtils.lerp(this.landDip, 0, Math.min(1, dt * 14));

    this.bobTimer += dt * (grounded && speed > 0.5 ? 2.2 + speed * 0.55 : 1.0);
    this._updateKnifeAnimation(dt);

    // 1. Actualizar Viewmodel en Primera Persona
    if (!this.isThirdPerson) {
      const targetSwayX = THREE.MathUtils.clamp(-lookDelta.x * 0.0018, -0.045, 0.045);
      const targetSwayY = THREE.MathUtils.clamp(lookDelta.y * 0.0018, -0.04, 0.04);
      this.swayPos.x = THREE.MathUtils.lerp(this.swayPos.x, targetSwayX, Math.min(1, dt * 14));
      this.swayPos.y = THREE.MathUtils.lerp(this.swayPos.y, targetSwayY, Math.min(1, dt * 14));

      const moveFactor = grounded && !isSurfing ? Math.min(1, speed / 8.0) : 0.15;
      const bobX = Math.cos(this.bobTimer * 2.0) * 0.011 * moveFactor;
      const bobY = Math.abs(Math.sin(this.bobTimer * 2.0)) * 0.012 * moveFactor;

      this.vmRoot.position.set(
        this.swayPos.x + bobX,
        this.swayPos.y - bobY - this.landDip,
        0
      );
      this.vmRoot.rotation.z = -cameraRoll * 0.85 - this.swayPos.x * 1.4;
    }

    // 2. Actualizar Modelo de Irene en Tercera Persona / Menú Principal
    if (this.thirdPersonGroup.visible && playerState.position) {
      this.thirdPersonGroup.position.copy(playerState.position);
      this.thirdPersonGroup.rotation.y = playerState.yaw || 0;

      // Encoger piernas en Crouch-Jump
      const crouchOffset = isCrouching ? 0.24 : 0;
      this.torso.position.y = THREE.MathUtils.lerp(this.torso.position.y, 0.98 - crouchOffset, Math.min(1, dt * 14));
      this.torso.rotation.z = -cameraRoll * 1.6;
      this.torso.rotation.x = isCrouching ? 0.22 : Math.min(0.18, speed * 0.015);

      // Giro de cabeza suave en menú principal o pitch en partida
      this.head.rotation.x = -(playerState.pitch || 0) * 0.55;
      if (playerState.isMenuShowcase) {
        this.head.rotation.y = Math.sin(elapsedTime * 0.65) * 0.24;
      } else {
        this.head.rotation.y = 0;
      }

      if (!grounded && !isSurfing) {
        // Pose aérea de parkour
        const tuck = isCrouching ? 0.95 : 0.45;
        this.leftLeg.rotation.x = -tuck;
        this.rightLeg.rotation.x = tuck * 0.65;
        this.leftArm.rotation.x = -0.55;
        this.rightArm.rotation.x = -0.35;
      } else if (isSurfing) {
        // Pose equilibrada de surf en rampa
        this.leftLeg.rotation.x = -0.35;
        this.rightLeg.rotation.x = 0.35;
        this.leftArm.rotation.z = -0.45;
        this.rightArm.rotation.z = 0.45;
      } else if (speed > 0.35) {
        // Zancada de carrera
        const stride = Math.sin(this.bobTimer * 2.4) * Math.min(0.85, speed * 0.09);
        this.leftLeg.rotation.x = stride;
        this.rightLeg.rotation.x = -stride;
        this.leftArm.rotation.x = -stride * 0.7;
        this.rightArm.rotation.x = stride * 0.6;
        this.leftArm.rotation.z = 0;
        this.rightArm.rotation.z = 0;
      } else {
        // Reposo natural
        const breathe = Math.sin(elapsedTime * 2.0) * 0.03;
        this.leftLeg.rotation.x = 0;
        this.rightLeg.rotation.x = 0;
        this.leftArm.rotation.x = breathe;
        this.rightArm.rotation.x = -breathe;
        this.leftArm.rotation.z = -0.06;
        this.rightArm.rotation.z = 0.06;
      }

      // Rotación del cuchillo en tercera persona si está haciendo truco
      if (this.knifeState !== 'idle') {
        this.tpKnife.rotation.x += dt * 18;
      } else {
        this.tpKnife.rotation.x = Math.PI * 0.35;
      }
    }
  }

  renderViewmodel() {
    if (this.isThirdPerson) return;
    this.renderer.clearDepth();
    this.renderer.render(this.vmScene, this.vmCamera);
  }
}