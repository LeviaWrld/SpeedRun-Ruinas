import * as THREE from 'three';
import { createGoldenHourVegetationMaterial } from './shaders.js';

export const LEVELS_META = [
  {
    id: 1,
    code: '01',
    name: 'LOS TRIGALES DEL ACUEDUCTO',
    targetTime: 35.0,
    totalRelics: 3,
    radioKey: 'level1'
  },
  {
    id: 2,
    code: '02',
    name: 'LA GRANJA DEL OBSERVATORIO',
    targetTime: 48.0,
    totalRelics: 4,
    radioKey: 'level2'
  },
  {
    id: 3,
    code: '03',
    name: 'EL CAÑÓN DE LAS ESPIGAS',
    targetTime: 65.0,
    totalRelics: 5,
    radioKey: 'level3'
  }
];

export class LevelManager {
  constructor(scene, textureBank, sunDirection) {
    this.scene = scene;
    this.textureBank = textureBank;
    this.mats = textureBank.materials;

    this.levelRoot = new THREE.Group();
    this.scene.add(this.levelRoot);

    this.vegetationMat = createGoldenHourVegetationMaterial(
      textureBank.textures.wheat,
      sunDirection
    );

    // Materiales emissivos compartidos (disparan Bloom dorado)
    this.amberGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffb74d',
      emissive: '#ff8f00',
      emissiveIntensity: 1.85,
      roughness: 0.25
    });

    this.bridgeMat = new THREE.MeshStandardMaterial({
      color: '#ffd180',
      emissive: '#ff9100',
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.72,
      roughness: 0.2
    });

    this.currentLevelId = 1;
    this.currentData = null;
  }

  _clearLevel() {
    while (this.levelRoot.children.length > 0) {
      const child = this.levelRoot.children[0];
      this.levelRoot.remove(child);
      if (child.isInstancedMesh) {
        child.geometry.dispose();
      }
    }
  }

  loadLevel(levelId) {
    this._clearLevel();
    this.currentLevelId = levelId;

    const data = {
      id: levelId,
      spawnPos: new THREE.Vector3(0, 1.0, 0),
      spawnYaw: 0,
      fallY: -12,
      colliders: [],
      jumpPads: [],
      lightBridges: [],
      pendulums: [],
      relics: [],
      finishPos: new THREE.Vector3(0, 2, -100),
      valve: null,
      radioLed: null
    };

    this._buildValleyMeadowAndWheat(data, levelId);
    this._buildFieldRadio(data, new THREE.Vector3(-2.3, 1.0, -2.2));

    if (levelId === 1) {
      this._buildLevel1Aqueduct(data);
    } else if (levelId === 2) {
      this._buildLevel2ObservatoryFarm(data);
    } else {
      this._buildLevel3CanyonSurf(data);
    }

    this._buildFinishMonolith(data, data.finishPos);
    this.currentData = data;
    return data;
  }

  resetDynamicEntities() {
    if (!this.currentData) return;
    for (const relic of this.currentData.relics) {
      relic.collected = false;
      relic.mesh.visible = true;
    }
    for (const bridge of this.currentData.lightBridges) {
      bridge.collider.active = true;
      bridge.mesh.visible = true;
      bridge.mesh.material.opacity = 0.75;
      bridge.triggered = false;
      bridge.timer = 0;
    }
    for (const pad of this.currentData.jumpPads) {
      pad.cooldown = 0;
    }
  }

  _addBox(data, { pos, size, rot = [0, 0, 0], material = this.mats.concrete, surface = 'concrete', solid = true }) {
    const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.levelRoot.add(mesh);

    if (solid) {
      const quat = mesh.quaternion.clone();
      const invQuat = quat.clone().invert();
      const collider = {
        center: mesh.position.clone(),
        halfExtents: new THREE.Vector3(size[0] * 0.5, size[1] * 0.5, size[2] * 0.5),
        quaternion: quat,
        invQuaternion: invQuat,
        surface,
        active: true,
        mesh
      };
      data.colliders.push(collider);
      return collider;
    }
    return { mesh };
  }

  _addSurfRamp(data, { pos, length, width = 5.2, tiltRad = 0.90, yaw = 0 }) {
    // Rampa continua única inclinada lateralmente (~51.5°) para Surf sin ramp bugs
    const thickness = 0.9;
    const euler = new THREE.Euler(0, yaw, tiltRad, 'YXZ');
    const quat = new THREE.Quaternion().setFromEuler(euler);

    const geo = new THREE.BoxGeometry(width, thickness, length);
    const mesh = new THREE.Mesh(geo, this.mats.surfConcrete);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.quaternion.copy(quat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.levelRoot.add(mesh);

    // Borde dorado guía en la arista superior para legibilidad rápida
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, length), this.amberGlowMat);
    trim.position.set(tiltRad > 0 ? -width * 0.48 : width * 0.48, thickness * 0.48, 0);
    mesh.add(trim);

    data.colliders.push({
      center: mesh.position.clone(),
      halfExtents: new THREE.Vector3(width * 0.5, thickness * 0.5, length * 0.5),
      quaternion: quat.clone(),
      invQuaternion: quat.clone().invert(),
      surface: 'concrete',
      active: true,
      mesh
    });
  }

  _addJumpPad(data, pos, impulseVec) {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.28, 20),
      this.mats.metal
    );
    base.position.copy(pos);
    base.receiveShadow = true;

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.32, 20),
      this.amberGlowMat
    );
    ring.position.copy(pos);

    this.levelRoot.add(base, ring);
    data.jumpPads.push({
      position: pos.clone(),
      radius: 1.55,
      impulse: impulseVec.clone(),
      cooldown: 0,
      ring
    });
  }

  _addLightBridge(data, { pos, size }) {
    const mat = this.bridgeMat.clone();
    const collider = this._addBox(data, {
      pos,
      size,
      material: mat,
      surface: 'concrete',
      solid: true
    });

    const bridgeObj = {
      collider,
      mesh: collider.mesh,
      triggered: false,
      timer: 0
    };

    collider.onStep = () => {
      if (!bridgeObj.triggered && collider.active) {
        bridgeObj.triggered = true;
        bridgeObj.timer = 0;
      }
    };

    data.lightBridges.push(bridgeObj);
  }

  _addPendulum(data, { pivotPos, length, period = 2.6, maxAngle = 0.72, phase = 0 }) {
    const pivotGroup = new THREE.Group();
    pivotGroup.position.copy(pivotPos);

    // Arco de soporte oxidado
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10, 0.7, 0.7), this.mats.metal);
    beam.position.copy(pivotPos);
    beam.castShadow = true;
    this.levelRoot.add(beam);

    // Cadena/barra y contrapeso oxidado
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, length, 8), this.mats.metal);
    rod.position.y = -length * 0.5;
    rod.castShadow = true;

    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 2.8), this.mats.metal);
    blade.position.y = -length;
    blade.castShadow = true;

    const hazardStrip = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.22, 2.84), this.amberGlowMat);
    hazardStrip.position.y = -length - 0.55;

    pivotGroup.add(rod, blade, hazardStrip);
    this.levelRoot.add(pivotGroup);

    data.pendulums.push({
      group: pivotGroup,
      pivotPos: pivotPos.clone(),
      length,
      period,
      maxAngle,
      phase,
      bobWorldPos: new THREE.Vector3(pivotPos.x, pivotPos.y - length, pivotPos.z),
      hitRadius: 1.55,
      hitCooldown: 0
    });
  }

  _addRelic(data, pos, index) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), this.amberGlowMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 8, 24), this.amberGlowMat);
    group.add(core, halo);
    this.levelRoot.add(group);

    data.relics.push({
      index,
      position: pos.clone(),
      mesh: group,
      halo,
      collected: false
    });
  }

  _buildFieldRadio(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    // Caja militar de suministros
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.75), this.mats.metal);
    crate.position.y = 0.375;
    crate.castShadow = true;
    crate.receiveShadow = true;

    // Cuerpo de la radio UNIDAD-04
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.32), this.mats.gloves);
    body.position.set(0, 0.92, 0);
    body.rotation.y = 0.45;
    body.castShadow = true;

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.85, 6), this.mats.metal);
    antenna.position.set(-0.18, 1.38, 0.05);

    const ledMat = new THREE.MeshStandardMaterial({
      color: '#ffb74d',
      emissive: '#ff6f00',
      emissiveIntensity: 2.0
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), ledMat);
    led.position.set(0.14, 0.98, 0.16);
    body.add(led);

    group.add(crate, body, antenna);
    this.levelRoot.add(group);
    data.radioLed = led;
  }

  _buildFinishMonolith(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.2, 0.85), this.mats.concrete);
    leftPillar.position.set(-2.2, 3.1, 0);
    leftPillar.castShadow = true;

    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 2.2;

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 1.1), this.mats.concrete);
    lintel.position.set(0, 6.4, 0);
    lintel.castShadow = true;

    const portalCore = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 5.8),
      new THREE.MeshBasicMaterial({
        color: '#ffca6b',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide
      })
    );
    portalCore.position.set(0, 3.0, 0);

    group.add(leftPillar, rightPillar, lintel, portalCore);
    this.levelRoot.add(group);
  }

  _buildValleyMeadowAndWheat(data, levelId) {
    // Suelo de prado amplio (en Nivel 3 es el fondo profundo del cañón)
    const groundY = levelId === 3 ? -26 : -3.5;
    data.fallY = levelId === 3 ? -21 : -10.5;

    const meadowGeo = new THREE.PlaneGeometry(520, 520);
    const meadow = new THREE.Mesh(meadowGeo, this.mats.grass);
    meadow.rotation.x = -Math.PI * 0.5;
    meadow.position.set(0, groundY, -130);
    meadow.receiveShadow = true;
    this.levelRoot.add(meadow);

    // Colinas lejanas en el horizonte
    const hillPositions = [
      [-95, groundY + 12, -230, 65],
      [85, groundY + 15, -250, 75],
      [-140, groundY + 10, -90, 55],
      [135, groundY + 11, -110, 58]
    ];
    hillPositions.forEach(([x, y, z, r]) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.55, 16), this.mats.grass);
      hill.position.set(x, y, z);
      this.levelRoot.add(hill);
    });

    // InstancedMesh de espigas de trigo dorado (1 sola draw call para miles de tallos)
    const stalkCount = levelId === 3 ? 2800 : 4200;
    const bladeGeo = new THREE.PlaneGeometry(0.65, 1.45, 1, 3);
    bladeGeo.translate(0, 0.725, 0);

    const wheatInstanced = new THREE.InstancedMesh(bladeGeo, this.vegetationMat, stalkCount);
    wheatInstanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < stalkCount; i++) {
      let wx = (Math.random() - 0.5) * 210;
      let wz = 20 - Math.random() * 290;
      let wy = groundY;

      // Mantener despejada la línea central del recorrido en niveles 1 y 2
      if (levelId !== 3 && Math.abs(wx) < 9.5) {
        wx += wx >= 0 ? 10.5 : -10.5;
      }
      // En Nivel 3, colocar el trigo en las mesetas superiores del cañón
      if (levelId === 3) {
        wy = 1.5;
        wx = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 65);
      }

      dummy.position.set(wx, wy, wz);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      const scale = 0.85 + Math.random() * 0.55;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      wheatInstanced.setMatrixAt(i, dummy.matrix);
    }
    wheatInstanced.instanceMatrix.needsUpdate = true;
    this.levelRoot.add(wheatInstanced);
  }

  // NIVEL 1: Los Trigales del Acueducto (Objetivo: 35s)
  _buildLevel1Aqueduct(data) {
    data.spawnPos.set(0, 1.0, 2);

    // 1. Plataforma inicial y recta de aceleración para Bunny Hop
    this._addBox(data, { pos: [0, 0.5, -14], size: [8, 1, 38] });
    this._addRelic(data, new THREE.Vector3(0, 2.2, -26), 1);

    // 2. Primer salto sobre el canal roto del acueducto
    this._addBox(data, { pos: [0, 0.8, -46], size: [6.5, 1.2, 16] });
    // Arcos decorativos debajo
    this._addBox(data, { pos: [-2.8, -2.0, -46], size: [0.9, 5, 1.4], solid: false });
    this._addBox(data, { pos: [2.8, -2.0, -46], size: [0.9, 5, 1.4], solid: false });

    // 3. Vigas metálicas paralelas de equilibrio rápido
    this._addBox(data, { pos: [-2.2, 1.1, -67], size: [1.35, 0.6, 18], material: this.mats.metal });
    this._addBox(data, { pos: [2.2, 1.1, -67], size: [1.35, 0.6, 18], material: this.mats.metal });
    this._addRelic(data, new THREE.Vector3(2.2, 2.6, -68), 2);

    // 4. Plataformas escalonadas (Crouch-Jump / Air-Strafe)
    this._addBox(data, { pos: [0, 1.6, -86], size: [6, 1, 10] });
    this._addBox(data, { pos: [-3.5, 2.4, -101], size: [5.5, 1, 10] });
    this._addBox(data, { pos: [2.5, 3.1, -117], size: [5.5, 1, 12] });
    this._addRelic(data, new THREE.Vector3(-3.5, 4.1, -101), 3);

    // 5. Tramo final hacia el monolito
    this._addBox(data, { pos: [0, 3.2, -142], size: [8, 1.2, 26] });
    data.finishPos.set(0, 3.8, -151);
  }

  // NIVEL 2: La Granja del Observatorio (Objetivo: 48s + Placas + Puentes de Luz + Válvula Roja)
  _buildLevel2ObservatoryFarm(data) {
    data.spawnPos.set(0, 1.0, 2);

    // Plaza inicial + Granero lateral izquierdo con la Válvula Roja Secreta
    this._addBox(data, { pos: [0, 0.5, -10], size: [10, 1, 28] });

    // Granero viejo y pasarela hacia la válvula roja en el trigal
    this._addBox(data, { pos: [-11, -1.5, -14], size: [8, 0.8, 12], surface: 'grass' });
    this._addBox(data, { pos: [-12.5, 1.2, -14], size: [4.5, 4.8, 6.5], material: this.mats.metal });
    this._buildSecretRedValve(data, new THREE.Vector3(-12.5, 0.4, -10.2));

    // Primera placa de impulso hacia el silo elevado
    this._addJumpPad(data, new THREE.Vector3(0, 1.1, -21), new THREE.Vector3(0, 13.8, -14.5));

    // Silo 1
    this._addBox(data, { pos: [0, 6.0, -42], size: [7.5, 1, 14] });
    this._addRelic(data, new THREE.Vector3(0, 7.8, -42), 1);

    // Puente de luz ámbar temporal 1
    this._addLightBridge(data, { pos: [0, 6.0, -59], size: [3.2, 0.25, 16] });

    // Silo 2 + desviación lateral con reliquia
    this._addBox(data, { pos: [0, 6.2, -76], size: [7, 1, 12] });
    this._addBox(data, { pos: [8.5, 6.8, -76], size: [4.2, 0.8, 6] });
    this._addRelic(data, new THREE.Vector3(8.5, 8.4, -76), 2);

    // Placa de impulso diagonal hacia la torre del observatorio
    this._addJumpPad(data, new THREE.Vector3(0, 6.8, -80), new THREE.Vector3(0, 14.5, -15.5));

    // Plataforma intermedia + Puente de luz ámbar 2
    this._addBox(data, { pos: [0, 11.2, -104], size: [7.5, 1, 14] });
    this._addRelic(data, new THREE.Vector3(0, 13.0, -104), 3);

    this._addLightBridge(data, { pos: [-3.5, 11.2, -121], size: [3.0, 0.25, 15] });
    this._addLightBridge(data, { pos: [3.2, 11.4, -138], size: [3.0, 0.25, 15] });
    this._addRelic(data, new THREE.Vector3(-3.5, 12.8, -121), 4);

    // Cúpula / Terraza del Observatorio (Meta)
    this._addBox(data, { pos: [0, 11.5, -160], size: [10, 1.2, 22] });
    data.finishPos.set(0, 12.1, -167);
  }

  _buildSecretRedValve(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 12), this.mats.metal);
    pipe.position.y = 0.2;

    const wheel = new THREE.Group();
    wheel.position.set(0, 0.75, 0.18);
    const redMat = new THREE.MeshStandardMaterial({
      color: '#d32f2f',
      emissive: '#5a0808',
      emissiveIntensity: 0.4,
      roughness: 0.4,
      metalness: 0.5
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 18), redMat);
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.04), redMat);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.04), redMat);
    wheel.add(rim, spoke1, spoke2);

    group.add(pipe, wheel);
    this.levelRoot.add(group);

    data.valve = {
      position: pos.clone(),
      wheel,
      activated: false,
      spinTimer: 0
    };
  }

  // NIVEL 3: El Cañón de las Espigas (Objetivo: 65s + Rampas Surf encadenadas + Péndulos)
  _buildLevel3CanyonSurf(data) {
    data.spawnPos.set(0, 2.0, 2);

    // Saliente inicial de concreto sobre el cañón
    this._addBox(data, { pos: [0, 1.5, -8], size: [7.5, 1, 22] });
    this._addRelic(data, new THREE.Vector3(0, 3.2, -16), 1);

    // Rampa de Surf 1 (inclinada a la derecha)
    this._addSurfRamp(data, { pos: [-3.2, 0.2, -38], length: 34, tiltRad: -0.92 });
    this._addRelic(data, new THREE.Vector3(-1.5, 2.2, -52), 2);

    // Rampa de Surf 2 (inclinada a la izquierda, encadenando flick aéreo)
    this._addSurfRamp(data, { pos: [3.4, -0.5, -76], length: 36, tiltRad: 0.92 });
    this._addRelic(data, new THREE.Vector3(1.6, 1.8, -91), 3);

    // Puente intermedio con Péndulos Oxidados estilo Half-Life
    this._addBox(data, { pos: [0, -1.2, -116], size: [6.2, 1, 32] });
    this._addPendulum(data, { pivotPos: new THREE.Vector3(0, 7.5, -108), length: 7.4, period: 2.5, phase: 0 });
    this._addPendulum(data, { pivotPos: new THREE.Vector3(0, 7.5, -124), length: 7.4, period: 2.5, phase: Math.PI });
    this._addRelic(data, new THREE.Vector3(0, 0.6, -116), 4);

    // Rampa de Surf 3 (larga hacia el altar final)
    this._addSurfRamp(data, { pos: [-3.5, -2.0, -155], length: 42, tiltRad: -0.90 });
    this._addRelic(data, new THREE.Vector3(-1.2, 0.5, -173), 5);

    // Altar del Cañón (Meta)
    this._addBox(data, { pos: [0, -2.2, -195], size: [9, 1.2, 24] });
    data.finishPos.set(0, -1.6, -203);
  }

  update(dt, elapsedTime, playerPos, radioSpeaking = false) {
    if (!this.currentData) return;

    // Actualizar shader de viento y reacción al jugador en trigales
    if (this.vegetationMat?.userData?.uTime) {
      this.vegetationMat.userData.uTime.value = elapsedTime;
      if (playerPos) {
        this.vegetationMat.userData.uPlayerPos.value.copy(playerPos);
      }
    }

    // Parpadeo de luz piloto en la radio UNIDAD-04
    if (this.currentData.radioLed) {
      const pulse = radioSpeaking
        ? 1.5 + Math.sin(elapsedTime * 22) * 1.4
        : 0.8 + Math.sin(elapsedTime * 3) * 0.4;
      this.currentData.radioLed.material.emissiveIntensity = pulse;
    }

    // Rotación de Reliquias Solares
    for (const relic of this.currentData.relics) {
      if (relic.collected) continue;
      relic.mesh.rotation.y = elapsedTime * 2.1 + relic.index;
      relic.halo.rotation.x = elapsedTime * 1.7;
    }

    // Enfriamiento y pulso de Placas de Impulso
    for (const pad of this.currentData.jumpPads) {
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt);
      pad.ring.position.y = pad.position.y + 0.04 + Math.sin(elapsedTime * 5) * 0.04;
    }

    // Temporizador de Puentes de Luz Ámbar (Nivel 2)
    for (const bridge of this.currentData.lightBridges) {
      if (!bridge.triggered) continue;
      bridge.timer += dt;
      if (bridge.timer < 2.6) {
        // Parpadeo de advertencia antes de desvanecerse
        if (bridge.timer > 1.7) {
          bridge.mesh.material.opacity = 0.25 + Math.abs(Math.sin(elapsedTime * 24)) * 0.55;
        }
      } else if (bridge.timer < 5.0) {
        bridge.collider.active = false;
        bridge.mesh.visible = false;
      } else {
        // Regenerar puente
        bridge.collider.active = true;
        bridge.mesh.visible = true;
        bridge.mesh.material.opacity = 0.72;
        bridge.triggered = false;
        bridge.timer = 0;
      }
    }

    // Oscilación de Péndulos Oxidados (Nivel 3)
    for (const pend of this.currentData.pendulums) {
      if (pend.hitCooldown > 0) pend.hitCooldown = Math.max(0, pend.hitCooldown - dt);
      const omega = (Math.PI * 2) / pend.period;
      const angle = Math.sin(elapsedTime * omega + pend.phase) * pend.maxAngle;
      pend.group.rotation.z = angle;

      pend.bobWorldPos.set(
        pend.pivotPos.x + Math.sin(angle) * pend.length,
        pend.pivotPos.y - Math.cos(angle) * pend.length,
        pend.pivotPos.z
      );
    }

    // Giro de la Válvula Roja Secreta si fue activada
    if (this.currentData.valve && this.currentData.valve.spinTimer > 0) {
      this.currentData.valve.spinTimer = Math.max(0, this.currentData.valve.spinTimer - dt);
      this.currentData.valve.wheel.rotation.z += dt * 9;
    }
  }
}