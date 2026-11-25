import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createGoldenHourVegetationMaterial } from './shaders.js';
import { HorizonScenery } from './horizon.js';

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

const COLORS = {
  amberMain: '#ffb74d',
  amberEmissive: '#ff8f00',
  amberSoft: '#ffd180',
  portalGold: '#ffca6b',
  valveRed: '#d32f2f',
  valveEmissive: '#7f0000',
  depressurizedPad: '#7a2b2b',
  depressurizedEmissive: '#b71c1c',
  depressurizedPipe: '#5c2626',
  depressurizedPipeEmissive: '#7f1d1d',
  dustGold: '#ffe0a3'
};

function applyBoxWorldUVs(geo, width, height, depth, tileMeters = 3.2) {
  const uv = geo.attributes.uv;
  // Orden de caras en BoxGeometry: +X, -X, +Y, -Y, +Z, -Z
  const faceScales = [
    [depth / tileMeters, height / tileMeters],
    [depth / tileMeters, height / tileMeters],
    [width / tileMeters, depth / tileMeters],
    [width / tileMeters, depth / tileMeters],
    [width / tileMeters, height / tileMeters],
    [width / tileMeters, height / tileMeters]
  ];

  for (let face = 0; face < 6; face++) {
    const [su, sv] = faceScales[face];
    for (let v = 0; v < 4; v++) {
      const idx = face * 4 + v;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
}

function createCrossedWheatGeometry() {
  const p1 = new THREE.PlaneGeometry(0.82, 1.55, 1, 3);
  p1.translate(0, 0.775, 0);

  const p2 = new THREE.PlaneGeometry(0.82, 1.55, 1, 3);
  p2.rotateY(Math.PI * 0.5);
  p2.translate(0, 0.775, 0);

  const merged = mergeGeometries([p1, p2], false);
  p1.dispose();
  p2.dispose();
  return merged;
}

function markDisposable(material) {
  material.userData.disposable = true;
  return material;
}

export class LevelManager {
  constructor(scene, textureBank, sunDirection) {
    this.scene = scene;
    this.textureBank = textureBank;
    this.mats = textureBank.materials;

    this.levelRoot = new THREE.Group();
    this.scene.add(this.levelRoot);

    // Paisaje lejano fuera de levelRoot (no se recrea por nivel ni afecta al raycaster)
    this.horizon = new HorizonScenery(this.scene, sunDirection);

    this.vegetationMat = createGoldenHourVegetationMaterial(
      textureBank.textures.wheat,
      sunDirection
    );

    this.amberGlowMat = new THREE.MeshStandardMaterial({
      color: COLORS.amberMain,
      emissive: COLORS.amberEmissive,
      emissiveIntensity: 1.85,
      roughness: 0.22,
      metalness: 0.15
    });

    this.softTrimGlowMat = new THREE.MeshStandardMaterial({
      color: COLORS.amberSoft,
      emissive: COLORS.amberEmissive,
      emissiveIntensity: 0.95,
      roughness: 0.3
    });

    this.bridgeMat = new THREE.MeshStandardMaterial({
      color: COLORS.amberSoft,
      emissive: '#ff9100',
      emissiveIntensity: 1.55,
      transparent: true,
      opacity: 0.72,
      roughness: 0.18
    });

    this.currentLevelId = 1;
    this.currentData = null;
  }

  _clearLevel() {
    this.levelRoot.traverse((obj) => {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of materials) {
          if (mat.userData?.disposable) {
            mat.dispose();
          }
        }
      }
    });

    while (this.levelRoot.children.length > 0) {
      this.levelRoot.remove(this.levelRoot.children[0]);
    }
  }

  loadLevel(levelId) {
    this._clearLevel();
    this.currentLevelId = levelId;
    this.horizon.setLevel(levelId);

    const data = {
      id: levelId,
      spawnPos: new THREE.Vector3(0, 1.0, 2),
      spawnYaw: 0,
      fallY: -12,
      colliders: [],
      jumpPads: [],
      lightBridges: [],
      pendulums: [],
      relics: [],
      finishPos: new THREE.Vector3(0, 2, -100),
      valve: null,
      pressurePipes: [],
      radioLed: null,
      finishVisuals: null,
      dustMotes: null
    };

    this._buildValleyMeadowAndWheat(data, levelId);
    this._buildGoldenDustMotes(data, levelId);

    // Apoyar la radio exactamente sobre la superficie inicial de cada nivel
    const radioY = levelId === 3 ? 2.05 : 1.05;
    this._buildFieldRadio(data, new THREE.Vector3(-2.3, radioY, -2.2));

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
      bridge.mesh.material.opacity = 0.72;
      bridge.triggered = false;
      bridge.timer = 0;
    }

    for (const pad of this.currentData.jumpPads) {
      pad.cooldown = 0;
    }

    if (this.currentData.valve) {
      this.currentData.valve.activated = false;
      this.currentData.valve.spinTimer = 0;
      this.currentData.valve._pressurized = false;
      this._setPressureState(this.currentData, false);
    }
  }

  _setPressureState(data, pressurized) {
    for (const pad of data.jumpPads) {
      if (!pad.requiresPressure) continue;
      pad.pressurized = pressurized;
      pad.impulse.copy(pressurized ? pad.chargedImpulse : pad.unpressurizedImpulse);

      if (pressurized) {
        pad.ring.material.color.set(COLORS.amberMain);
        pad.ring.material.emissive.set(COLORS.amberEmissive);
        pad.ring.material.emissiveIntensity = 2.15;
        if (pad.pulseRing) pad.pulseRing.visible = true;
      } else {
        pad.ring.material.color.set(COLORS.depressurizedPad);
        pad.ring.material.emissive.set(COLORS.depressurizedEmissive);
        pad.ring.material.emissiveIntensity = 0.45;
        if (pad.pulseRing) pad.pulseRing.visible = false;
      }
    }

    for (const pipeMat of data.pressurePipes) {
      if (pressurized) {
        pipeMat.color.set(COLORS.amberMain);
        pipeMat.emissive.set(COLORS.amberEmissive);
        pipeMat.emissiveIntensity = 1.65;
      } else {
        pipeMat.color.set(COLORS.depressurizedPipe);
        pipeMat.emissive.set(COLORS.depressurizedPipeEmissive);
        pipeMat.emissiveIntensity = 0.25;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // CONSTRUCTORES DE ARQUITECTURA Y ENTIDADES
  // ---------------------------------------------------------------------------

  _addBox(
    data,
    {
      pos,
      size,
      rot = [0, 0, 0],
      material = this.mats.concrete,
      surface = 'concrete',
      solid = true,
      trim = false
    }
  ) {
    const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    applyBoxWorldUVs(geo, size[0], size[1], size[2], material === this.mats.metal ? 2.6 : 3.4);

    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    if (trim && size[0] >= 4 && size[2] >= 6) {
      const curbGeo = new THREE.BoxGeometry(0.24, 0.16, size[2]);
      applyBoxWorldUVs(curbGeo, 0.24, 0.16, size[2], 2.5);

      const leftCurb = new THREE.Mesh(curbGeo, this.mats.metal);
      leftCurb.position.set(-size[0] * 0.5 + 0.12, size[1] * 0.5 + 0.08, 0);
      leftCurb.castShadow = true;

      const rightCurb = leftCurb.clone();
      rightCurb.position.x = size[0] * 0.5 - 0.12;

      // Líneas guía ámbar discretas en los bordes para mejorar lectura espacial
      const stripGeo = new THREE.BoxGeometry(0.06, 0.03, Math.max(2, size[2] - 0.8));
      const leftStrip = new THREE.Mesh(stripGeo, this.softTrimGlowMat);
      leftStrip.position.set(-size[0] * 0.5 + 0.3, size[1] * 0.5 + 0.015, 0);

      const rightStrip = leftStrip.clone();
      rightStrip.position.x = size[0] * 0.5 - 0.3;

      // Viga estructural inferior para dar peso visual a las plataformas
      const keelGeo = new THREE.BoxGeometry(size[0] * 0.62, 0.38, size[2] * 0.92);
      applyBoxWorldUVs(keelGeo, size[0] * 0.62, 0.38, size[2] * 0.92, 3.0);
      const keel = new THREE.Mesh(keelGeo, this.mats.metal);
      keel.position.set(0, -size[1] * 0.5 - 0.19, 0);

      mesh.add(leftCurb, rightCurb, leftStrip, rightStrip, keel);
    }

    this.levelRoot.add(mesh);

    if (solid) {
      const quat = mesh.quaternion.clone();
      const collider = {
        center: mesh.position.clone(),
        halfExtents: new THREE.Vector3(size[0] * 0.5, size[1] * 0.5, size[2] * 0.5),
        quaternion: quat,
        invQuaternion: quat.clone().invert(),
        surface,
        active: true,
        mesh
      };
      data.colliders.push(collider);
      return collider;
    }

    return { mesh };
  }

  _addAqueductArch(data, x, topY, z, width = 6.5) {
    const legH = 6.5;
    const legOffset = width * 0.42;

    // Pilares laterales
    this._addBox(data, { pos: [x - legOffset, topY - legH * 0.5, z], size: [1.1, legH, 1.4], solid: false });
    this._addBox(data, { pos: [x + legOffset, topY - legH * 0.5, z], size: [1.1, legH, 1.4], solid: false });

    // Capiteles superiores y basamentos para silueta arquitectónica
    this._addBox(data, { pos: [x - legOffset, topY - 0.2, z], size: [1.45, 0.36, 1.75], material: this.mats.metal, solid: false });
    this._addBox(data, { pos: [x + legOffset, topY - 0.2, z], size: [1.45, 0.36, 1.75], material: this.mats.metal, solid: false });
    this._addBox(data, { pos: [x - legOffset, topY - legH + 0.3, z], size: [1.5, 0.6, 1.8], solid: false });
    this._addBox(data, { pos: [x + legOffset, topY - legH + 0.3, z], size: [1.5, 0.6, 1.8], solid: false });

    // Arco y piedra clave central
    const archRadius = width * 0.36;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(archRadius, 0.42, 10, 22, Math.PI),
      this.mats.concrete
    );
    arch.position.set(x, topY - 2.6, z);
    arch.castShadow = true;
    arch.receiveShadow = true;

    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 1.15), this.mats.metal);
    keystone.position.set(x, topY - 2.6 + archRadius, z);
    keystone.castShadow = true;

    this.levelRoot.add(arch, keystone);
  }

  _addSiloTower(x, baseY, z, radius = 3.8, height = 13) {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);

    // Base de hormigón
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.08, radius * 1.12, 1.1, 24),
      this.mats.concrete
    );
    plinth.position.y = 0.55;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 24),
      this.mats.metal
    );
    body.position.y = height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 1.07, 2.8, 24),
      this.mats.metal
    );
    roof.position.y = height + 1.4;
    roof.castShadow = true;

    // Remate superior + baliza cálida
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 0.8, 12), this.mats.metal);
    finial.position.y = height + 2.95;

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), this.amberGlowMat);
    beacon.position.y = height + 3.45;

    for (let i = 1; i <= 3; i++) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(radius + 0.06, 0.08, 6, 24),
        this.mats.metal
      );
      band.rotation.x = Math.PI * 0.5;
      band.position.y = (height / 4) * i;
      group.add(band);
    }

    group.add(plinth, body, roof, finial, beacon);
    this.levelRoot.add(group);
  }

  _addSurfRamp(data, { pos, length, width = 5.4, tiltRad = 0.90, yaw = 0 }) {
    const thickness = 0.95;
    const euler = new THREE.Euler(0, yaw, tiltRad, 'YXZ');
    const quat = new THREE.Quaternion().setFromEuler(euler);

    const geo = new THREE.BoxGeometry(width, thickness, length);
    applyBoxWorldUVs(geo, width, thickness, length, 3.0);

    const mesh = new THREE.Mesh(geo, this.mats.surfConcrete);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.quaternion.copy(quat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.levelRoot.add(mesh);

    const spineGeo = new THREE.BoxGeometry(0.6, 0.7, length);
    applyBoxWorldUVs(spineGeo, 0.6, 0.7, length, 2.6);
    const spine = new THREE.Mesh(spineGeo, this.mats.metal);
    spine.position.set(0, -thickness * 0.75, 0);
    mesh.add(spine);

    // Borde superior brillante + línea inferior tenue para guiar el ángulo de surf
    const topSide = tiltRad > 0 ? -width * 0.48 : width * 0.48;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, length), this.amberGlowMat);
    trim.position.set(topSide, thickness * 0.48, 0);

    const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, length), this.softTrimGlowMat);
    lowerTrim.position.set(-topSide, thickness * 0.48, 0);

    mesh.add(trim, lowerTrim);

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

  _addJumpPad(data, pos, impulseVec, options = {}) {
    const { requiresPressure = false, unpressurizedImpulse = null } = options;

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.72, 0.28, 24),
      this.mats.metal
    );
    base.position.copy(pos);
    base.castShadow = true;
    base.receiveShadow = true;

    const ringMat = requiresPressure ? markDisposable(this.amberGlowMat.clone()) : this.amberGlowMat;
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.32, 24),
      ringMat
    );
    ring.position.copy(pos);

    // Aro holográfico ascendente para feedback visual de impulso activo
    const pulseMat = markDisposable(
      new THREE.MeshBasicMaterial({
        color: COLORS.amberSoft,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide
      })
    );
    const pulseRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.045, 8, 24), pulseMat);
    pulseRing.rotation.x = Math.PI * 0.5;
    pulseRing.position.set(pos.x, pos.y + 0.25, pos.z);
    pulseRing.visible = !requiresPressure;

    this.levelRoot.add(base, ring, pulseRing);

    const lowImpulse = unpressurizedImpulse
      ? unpressurizedImpulse.clone()
      : new THREE.Vector3(impulseVec.x * 0.45, Math.min(impulseVec.y * 0.52, 9.2), impulseVec.z * 0.45);

    data.jumpPads.push({
      position: pos.clone(),
      radius: 1.65,
      impulse: (requiresPressure ? lowImpulse : impulseVec).clone(),
      chargedImpulse: impulseVec.clone(),
      unpressurizedImpulse: lowImpulse,
      requiresPressure,
      pressurized: !requiresPressure,
      cooldown: 0,
      ring,
      pulseRing
    });
  }

  _addPressurePipeSegment(data, start, end, pipeMat) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, len, 10),
      pipeMat
    );
    pipe.position.copy(start).add(end).multiplyScalar(0.5);
    pipe.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.levelRoot.add(pipe);

    // Junta metálica en el origen del tramo
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), this.mats.metal);
    joint.position.copy(start);
    this.levelRoot.add(joint);
  }

  _addLightBridge(data, { pos, size }) {
    const mat = markDisposable(this.bridgeMat.clone());
    const collider = this._addBox(data, {
      pos,
      size,
      material: mat,
      surface: 'concrete',
      solid: true
    });

    // Proyectores metálicos en ambos extremos para anclar visualmente el haz de luz
    const emitterGeo = new THREE.BoxGeometry(size[0] + 0.35, 0.32, 0.38);
    const frontEmitter = new THREE.Mesh(emitterGeo, this.mats.metal);
    frontEmitter.position.set(pos[0], pos[1], pos[2] + size[2] * 0.5);

    const backEmitter = frontEmitter.clone();
    backEmitter.position.z = pos[2] - size[2] * 0.5;
    this.levelRoot.add(frontEmitter, backEmitter);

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

    const beamGeo = new THREE.BoxGeometry(10.5, 0.75, 0.75);
    applyBoxWorldUVs(beamGeo, 10.5, 0.75, 0.75, 2.5);
    const beam = new THREE.Mesh(beamGeo, this.mats.metal);
    beam.position.copy(pivotPos);
    beam.castShadow = true;

    // Eje central del péndulo
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 14), this.mats.metal);
    hub.rotation.x = Math.PI * 0.5;
    hub.position.copy(pivotPos);
    this.levelRoot.add(beam, hub);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, length, 10), this.mats.metal);
    rod.position.y = -length * 0.5;
    rod.castShadow = true;

    const bladeGeo = new THREE.BoxGeometry(1.15, 1.65, 2.85);
    applyBoxWorldUVs(bladeGeo, 1.15, 1.65, 2.85, 2.2);
    const blade = new THREE.Mesh(bladeGeo, this.mats.metal);
    blade.position.y = -length;
    blade.castShadow = true;

    const hazardStrip = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 2.88), this.amberGlowMat);
    hazardStrip.position.y = -length - 0.55;

    const topStrip = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 2.88), this.softTrimGlowMat);
    topStrip.position.y = -length + 0.6;

    pivotGroup.add(rod, blade, hazardStrip, topStrip);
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
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.042, 10, 28), this.amberGlowMat);
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.025, 8, 28), this.softTrimGlowMat);
    outerHalo.rotation.y = Math.PI * 0.5;

    group.add(core, halo, outerHalo);
    this.levelRoot.add(group);

    data.relics.push({
      index,
      position: pos.clone(),
      mesh: group,
      halo,
      outerHalo,
      collected: false
    });
  }

  _buildFieldRadio(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const crateGeo = new THREE.BoxGeometry(0.95, 0.75, 0.75);
    applyBoxWorldUVs(crateGeo, 0.95, 0.75, 0.75, 1.2);
    const crate = new THREE.Mesh(crateGeo, this.mats.metal);
    crate.position.y = 0.375;
    crate.castShadow = true;
    crate.receiveShadow = true;

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.32), this.mats.gloves);
    body.position.set(0, 0.92, 0);
    body.rotation.y = 0.45;
    body.castShadow = true;

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.85, 8), this.mats.metal);
    antenna.position.set(-0.18, 1.38, 0.05);

    const ledMat = markDisposable(
      new THREE.MeshStandardMaterial({
        color: COLORS.amberMain,
        emissive: '#ff6f00',
        emissiveIntensity: 2.0
      })
    );
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), ledMat);
    led.position.set(0.14, 0.06, 0.16);
    body.add(led);

    group.add(crate, body, antenna);
    this.levelRoot.add(group);
    data.radioLed = led;
  }

  _buildFinishMonolith(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    // Pedestal escalonado
    const dais = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.32, 2.8), this.mats.concrete);
    dais.position.set(0, 0.16, 0);
    dais.receiveShadow = true;

    const pillarGeo = new THREE.BoxGeometry(0.95, 6.4, 0.95);
    applyBoxWorldUVs(pillarGeo, 0.95, 6.4, 0.95, 2.5);

    const leftPillar = new THREE.Mesh(pillarGeo, this.mats.concrete);
    leftPillar.position.set(-2.2, 3.2, 0);
    leftPillar.castShadow = true;

    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 2.2;

    // Bandas luminosas interiores en los pilares
    const innerStripGeo = new THREE.BoxGeometry(0.08, 5.8, 0.22);
    const leftStrip = new THREE.Mesh(innerStripGeo, this.amberGlowMat);
    leftStrip.position.set(-1.72, 3.1, 0);
    const rightStrip = leftStrip.clone();
    rightStrip.position.x = 1.72;

    const lintelGeo = new THREE.BoxGeometry(5.8, 0.95, 1.15);
    applyBoxWorldUVs(lintelGeo, 5.8, 0.95, 1.15, 2.5);
    const lintel = new THREE.Mesh(lintelGeo, this.mats.concrete);
    lintel.position.set(0, 6.5, 0);
    lintel.castShadow = true;

    const portalMat = markDisposable(
      new THREE.MeshBasicMaterial({
        color: COLORS.portalGold,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide
      })
    );
    const portalCore = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.85), portalMat);
    portalCore.position.set(0, 3.05, 0);

    // Haz vertical suave para ubicar la meta desde lejos
    const beaconMat = markDisposable(
      new THREE.MeshBasicMaterial({
        color: COLORS.amberSoft,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const skyBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.35, 36, 16, 1, true), beaconMat);
    skyBeam.position.set(0, 24.5, 0);

    const portalLight = new THREE.PointLight(COLORS.amberMain, 3.2, 18, 1.6);
    portalLight.position.set(0, 3.4, 1.2);

    group.add(dais, leftPillar, rightPillar, leftStrip, rightStrip, lintel, portalCore, skyBeam, portalLight);
    this.levelRoot.add(group);

    data.finishVisuals = { portalCore, skyBeam, portalLight };
  }

  _buildValleyMeadowAndWheat(data, levelId) {
    const groundY = levelId === 3 ? -26 : -3.5;
    data.fallY = levelId === 3 ? -21 : -10.5;

    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), this.mats.grass);
    meadow.rotation.x = -Math.PI * 0.5;
    meadow.position.set(0, groundY, -130);
    meadow.receiveShadow = true;
    this.levelRoot.add(meadow);

    const stalkCount = levelId === 3 ? 2800 : 4500;
    const crossedGeo = createCrossedWheatGeometry();

    const wheatInstanced = new THREE.InstancedMesh(crossedGeo, this.vegetationMat, stalkCount);
    wheatInstanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < stalkCount; i++) {
      let wx = (Math.random() - 0.5) * 210;
      const wz = 20 - Math.random() * 290;
      let wy = groundY;

      if (levelId !== 3 && Math.abs(wx) < 9.5) {
        wx += wx >= 0 ? 10.5 : -10.5;
      }
      if (levelId === 3) {
        wy = 1.5;
        wx = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 65);
      }

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(
        (Math.random() - 0.5) * 0.14,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 0.14
      );
      const scaleXZ = 0.85 + Math.random() * 0.45;
      const scaleY = 0.82 + Math.random() * 0.62;
      dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      dummy.updateMatrix();
      wheatInstanced.setMatrixAt(i, dummy.matrix);
    }

    wheatInstanced.instanceMatrix.needsUpdate = true;
    this.levelRoot.add(wheatInstanced);
  }

  _buildGoldenDustMotes(data, levelId) {
    const count = 260;
    const positions = new Float32Array(count * 3);
    const minY = levelId === 3 ? -6 : 0.5;
    const maxY = levelId === 2 ? 18 : 14;

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 70;
      positions[i * 3 + 1] = minY + Math.random() * (maxY - minY);
      positions[i * 3 + 2] = 10 - Math.random() * 220;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = markDisposable(
      new THREE.PointsMaterial({
        color: COLORS.dustGold,
        size: 0.16,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      })
    );

    const points = new THREE.Points(geo, mat);
    this.levelRoot.add(points);
    data.dustMotes = points;
  }

  // ---------------------------------------------------------------------------
  // NIVELES
  // ---------------------------------------------------------------------------

  // NIVEL 1: Los Trigales del Acueducto
  _buildLevel1Aqueduct(data) {
    data.spawnPos.set(0, 1.0, 2);

    this._addBox(data, { pos: [0, 0.5, -14], size: [8, 1.1, 38], trim: true });
    this._addAqueductArch(data, 0, 0.2, -10, 8);
    this._addAqueductArch(data, 0, 0.2, -26, 8);
    this._addRelic(data, new THREE.Vector3(0, 2.2, -26), 1);

    this._addBox(data, { pos: [0, 0.8, -46], size: [6.8, 1.2, 16], trim: true });
    this._addAqueductArch(data, 0, 0.5, -46, 6.8);

    this._addBox(data, { pos: [-2.2, 1.1, -67], size: [1.35, 0.65, 18], material: this.mats.metal });
    this._addBox(data, { pos: [2.2, 1.1, -67], size: [1.35, 0.65, 18], material: this.mats.metal });
    this._addRelic(data, new THREE.Vector3(2.2, 2.6, -68), 2);

    this._addBox(data, { pos: [0, 1.6, -86], size: [6.2, 1.1, 10], trim: true });
    this._addBox(data, { pos: [-3.5, 2.4, -101], size: [5.6, 1.1, 10], trim: true });
    this._addBox(data, { pos: [2.5, 3.1, -117], size: [5.6, 1.1, 12], trim: true });
    this._addRelic(data, new THREE.Vector3(-3.5, 4.1, -101), 3);

    this._addBox(data, { pos: [0, 3.2, -140.5], size: [8.4, 1.2, 26], trim: true });
    this._addAqueductArch(data, 0, 2.8, -140.5, 8.4);
    data.finishPos.set(0, 3.8, -149.5);

    this._addSiloTower(-24, -3.5, -55, 4.2, 15);
    this._addSiloTower(-32, -3.5, -62, 3.4, 12);
    this._addSiloTower(28, -3.5, -110, 4.5, 16);
  }

  // NIVEL 2: La Granja del Observatorio
  _buildLevel2ObservatoryFarm(data) {
    data.spawnPos.set(0, 1.0, 2);

    // Plataforma de inicio (top Y = 1.05, Z: 4 a -24)
    this._addBox(data, { pos: [0, 0.5, -10], size: [10, 1.1, 28], trim: true });

    // Granero viejo y válvula hidráulica roja (activa presión de los impulsores)
    this._addBox(data, { pos: [-11, -1.5, -14], size: [8, 0.8, 12], surface: 'grass' });
    this._addBox(data, { pos: [-12.5, 1.2, -14], size: [4.5, 4.8, 6.5], material: this.mats.metal });
    this._buildSecretRedValve(data, new THREE.Vector3(-12.5, -0.2, -10.2));

    // Tubería guía visible desde la válvula hasta el Impulsor 1
    const pipeMat = markDisposable(
      new THREE.MeshStandardMaterial({
        color: COLORS.depressurizedPipe,
        emissive: COLORS.depressurizedPipeEmissive,
        emissiveIntensity: 0.25,
        roughness: 0.35,
        metalness: 0.5
      })
    );
    data.pressurePipes.push(pipeMat);
    this._addPressurePipeSegment(data, new THREE.Vector3(-12.5, -0.95, -10.2), new THREE.Vector3(-12.5, -0.95, -21.0), pipeMat);
    this._addPressurePipeSegment(data, new THREE.Vector3(-12.5, -0.95, -21.0), new THREE.Vector3(-4.8, 1.12, -21.0), pipeMat);
    this._addPressurePipeSegment(data, new THREE.Vector3(-4.8, 1.12, -21.0), new THREE.Vector3(-1.4, 1.12, -21.0), pipeMat);

    // Rampa de regreso (18°) a ras del patio (-1.10) hasta la plataforma principal (+1.05)
    this._addBox(data, {
      pos: [-6.0, -0.27, -13.25],
      size: [2.4, 0.5, 6.85],
      rot: [0.32, 0, 0],
      material: this.mats.metal,
      surface: 'concrete'
    });

    // Impulsor de retorno rápido desde el patio (siempre activo)
    this._addJumpPad(data, new THREE.Vector3(-8.4, -1.0, -18.2), new THREE.Vector3(8.5, 11.8, -2.5));

    // Impulsor 1 -> requiere presión de la válvula para alcanzar la Plataforma 2
    this._addJumpPad(
      data,
      new THREE.Vector3(0, 1.1, -21),
      new THREE.Vector3(0, 16.8, -14.8),
      { requiresPressure: true, unpressurizedImpulse: new THREE.Vector3(0, 8.8, -7.5) }
    );

    // Plataforma 2 (top Y = 5.75, Z: -33 a -51)
    this._addBox(data, { pos: [0, 5.2, -42], size: [8.0, 1.1, 18], trim: true });
    this._addSiloTower(-16, -3.5, -42, 4.4, 14);
    this._addRelic(data, new THREE.Vector3(0, 7.1, -42), 1);

    // Puente de luz 1 (brechas de 1.0 m en ambos extremos)
    this._addLightBridge(data, { pos: [0, 5.65, -60], size: [3.6, 0.25, 16] });

    // Plataforma 3 (top Y = 6.05, Z: -69 a -83)
    this._addBox(data, { pos: [0, 5.5, -76], size: [7.6, 1.1, 14], trim: true });
    this._addBox(data, { pos: [7.5, 5.65, -76], size: [4.2, 0.85, 6], trim: true });
    this._addRelic(data, new THREE.Vector3(7.5, 7.3, -76), 2);

    // Impulsor 2 -> también presurizado por la válvula
    this._addJumpPad(
      data,
      new THREE.Vector3(0, 6.1, -81),
      new THREE.Vector3(0, 17.0, -15.2),
      { requiresPressure: true, unpressurizedImpulse: new THREE.Vector3(0, 8.8, -7.5) }
    );

    // Plataforma 4 (top Y = 10.75, Z: -94 a -112)
    this._addBox(data, { pos: [0, 10.2, -103], size: [8.0, 1.1, 18], trim: true });
    this._addSiloTower(18, -3.5, -103, 4.8, 18);
    this._addRelic(data, new THREE.Vector3(0, 12.1, -103), 3);

    // Puentes de luz con salto diagonal limpio (~1.4 m entre bordes)
    this._addLightBridge(data, { pos: [-2.2, 10.65, -121.5], size: [3.4, 0.25, 16] });
    this._addLightBridge(data, { pos: [2.2, 10.75, -138.5], size: [3.4, 0.25, 16] });
    this._addRelic(data, new THREE.Vector3(-2.2, 12.2, -121.5), 4);

    // Plataforma final (top Y = 11.2, Z: -148 a -170)
    this._addBox(data, { pos: [0, 10.6, -159], size: [10.4, 1.2, 22], trim: true });
    data.finishPos.set(0, 11.2, -166);

    // Estado inicial: sin presión hasta girar la válvula
    this._setPressureState(data, false);
  }

  _buildSecretRedValve(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 14), this.mats.metal);
    pipe.position.y = 0.2;

    const wheel = new THREE.Group();
    wheel.position.set(0, 0.75, 0.18);

    const redMat = markDisposable(
      new THREE.MeshStandardMaterial({
        color: COLORS.valveRed,
        emissive: COLORS.valveEmissive,
        emissiveIntensity: 0.65,
        roughness: 0.4,
        metalness: 0.5
      })
    );

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 10, 20), redMat);
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.04), redMat);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.04), redMat);
    wheel.add(rim, spoke1, spoke2);

    group.add(pipe, wheel);
    this.levelRoot.add(group);

    data.valve = {
      position: pos.clone(),
      wheel,
      activated: false,
      spinTimer: 0,
      _pressurized: false
    };
  }

  // NIVEL 3: El Cañón de las Espigas
  _buildLevel3CanyonSurf(data) {
    data.spawnPos.set(0, 2.0, 2);

    this._addBox(data, { pos: [-26, -12, -100], size: [16, 28, 240], solid: false });
    this._addBox(data, { pos: [26, -12, -100], size: [16, 28, 240], solid: false });

    this._addBox(data, { pos: [0, 1.5, -8], size: [7.6, 1.1, 22], trim: true });
    this._addRelic(data, new THREE.Vector3(0, 3.2, -16), 1);

    this._addSurfRamp(data, { pos: [-3.2, 0.2, -38], length: 34, tiltRad: -0.92 });
    this._addRelic(data, new THREE.Vector3(-1.5, 2.2, -52), 2);

    this._addSurfRamp(data, { pos: [3.4, -0.5, -76], length: 36, tiltRad: 0.92 });
    this._addRelic(data, new THREE.Vector3(1.6, 1.8, -91), 3);

    this._addBox(data, { pos: [0, -1.2, -116], size: [6.4, 1.1, 32], trim: true });
    this._addPendulum(data, { pivotPos: new THREE.Vector3(0, 7.5, -108), length: 7.4, period: 2.5, phase: 0 });
    this._addPendulum(data, { pivotPos: new THREE.Vector3(0, 7.5, -124), length: 7.4, period: 2.5, phase: Math.PI });
    this._addRelic(data, new THREE.Vector3(0, 0.6, -116), 4);

    this._addSurfRamp(data, { pos: [-3.5, -2.0, -155], length: 42, tiltRad: -0.90 });
    this._addRelic(data, new THREE.Vector3(-1.2, 0.5, -173), 5);

    this._addBox(data, { pos: [0, -2.4, -193], size: [9.4, 1.2, 24], trim: true });
    data.finishPos.set(0, -1.8, -201);
  }

  // ---------------------------------------------------------------------------
  // BUCLE DE ACTUALIZACIÓN
  // ---------------------------------------------------------------------------

  update(dt, elapsedTime, playerPos, radioSpeaking = false) {
    if (!this.currentData) return;

    this.horizon.update(dt, elapsedTime);

    if (this.vegetationMat?.userData?.uTime) {
      this.vegetationMat.userData.uTime.value = elapsedTime;
      if (playerPos) {
        this.vegetationMat.userData.uPlayerPos.value.copy(playerPos);
      }
    }

    if (this.currentData.dustMotes) {
      this.currentData.dustMotes.position.x = Math.sin(elapsedTime * 0.25) * 1.4;
      this.currentData.dustMotes.position.y = Math.cos(elapsedTime * 0.35) * 0.45;
    }

    if (this.currentData.radioLed) {
      const pulse = radioSpeaking
        ? 1.5 + Math.sin(elapsedTime * 22) * 1.4
        : 0.8 + Math.sin(elapsedTime * 3) * 0.4;
      this.currentData.radioLed.material.emissiveIntensity = pulse;
    }

    if (this.currentData.finishVisuals) {
      const { portalCore, skyBeam, portalLight } = this.currentData.finishVisuals;
      const wave = 0.5 + 0.5 * Math.sin(elapsedTime * 2.8);
      portalCore.material.opacity = 0.28 + wave * 0.18;
      skyBeam.material.opacity = 0.1 + wave * 0.08;
      portalLight.intensity = 2.6 + wave * 1.2;
    }

    for (const relic of this.currentData.relics) {
      if (relic.collected) continue;
      relic.mesh.rotation.y = elapsedTime * 2.1 + relic.index;
      relic.mesh.position.y = relic.position.y + Math.sin(elapsedTime * 2.6 + relic.index) * 0.14;
      relic.halo.rotation.x = elapsedTime * 1.7;
      if (relic.outerHalo) {
        relic.outerHalo.rotation.z = -elapsedTime * 1.3;
      }
    }

    for (const pad of this.currentData.jumpPads) {
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt);
      const speed = pad.pressurized ? 6 : 2;
      const amp = pad.pressurized ? 0.045 : 0.015;
      pad.ring.position.y = pad.position.y + 0.04 + Math.sin(elapsedTime * speed) * amp;

      if (pad.pulseRing && pad.pulseRing.visible) {
        const cycle = (elapsedTime * 0.95) % 1;
        pad.pulseRing.position.y = pad.position.y + 0.2 + cycle * 1.05;
        const s = 1 - cycle * 0.35;
        pad.pulseRing.scale.set(s, s, 1);
        pad.pulseRing.material.opacity = (1 - cycle) * 0.55;
      }
    }

    const valve = this.currentData.valve;
    if (valve) {
      if ((valve.activated || valve.spinTimer > 0) && !valve._pressurized) {
        valve._pressurized = true;
        this._setPressureState(this.currentData, true);
      }
      if (valve.spinTimer > 0) {
        valve.spinTimer = Math.max(0, valve.spinTimer - dt);
        valve.wheel.rotation.z += dt * 9;
      }
    }

    const bridgeDuration = valve?._pressurized ? 3.4 : 2.6;
    const bridgeWarnAt = bridgeDuration - 0.9;
    const bridgeRespawnAt = bridgeDuration + 2.4;

    for (const bridge of this.currentData.lightBridges) {
      if (!bridge.triggered) continue;
      bridge.timer += dt;
      if (bridge.timer < bridgeDuration) {
        if (bridge.timer > bridgeWarnAt) {
          bridge.mesh.material.opacity = 0.25 + Math.abs(Math.sin(elapsedTime * 24)) * 0.55;
        }
      } else if (bridge.timer < bridgeRespawnAt) {
        bridge.collider.active = false;
        bridge.mesh.visible = false;
      } else {
        bridge.collider.active = true;
        bridge.mesh.visible = true;
        bridge.mesh.material.opacity = 0.72;
        bridge.triggered = false;
        bridge.timer = 0;
      }
    }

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
  }
}