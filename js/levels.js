import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

  return mergeGeometries([p1, p2], false);
}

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

  _addBox(data, { pos, size, rot = [0, 0, 0], material = this.mats.concrete, surface = 'concrete', solid = true, trim = false }) {
    const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    applyBoxWorldUVs(geo, size[0], size[1], size[2], material === this.mats.metal ? 2.6 : 3.4);

    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Agregar bordillos arquitectónicos metálicos/concreto para evitar apariencia de caja genérica
    if (trim && size[0] >= 4 && size[2] >= 6) {
      const curbGeo = new THREE.BoxGeometry(0.24, 0.16, size[2]);
      applyBoxWorldUVs(curbGeo, 0.24, 0.16, size[2], 2.5);
      const leftCurb = new THREE.Mesh(curbGeo, this.mats.metal);
      leftCurb.position.set(-size[0] * 0.5 + 0.12, size[1] * 0.5 + 0.08, 0);
      const rightCurb = leftCurb.clone();
      rightCurb.position.x = size[0] * 0.5 - 0.12;
      mesh.add(leftCurb, rightCurb);
    }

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

  _addAqueductArch(data, x, topY, z, width = 6.5) {
    // Pilares y arco de concreto detallado debajo de los tramos del acueducto
    const legH = 6.5;
    this._addBox(data, { pos: [x - width * 0.42, topY - legH * 0.5, z], size: [1.1, legH, 1.4], solid: false });
    this._addBox(data, { pos: [x + width * 0.42, topY - legH * 0.5, z], size: [1.1, legH, 1.4], solid: false });

    const archGeo = new THREE.TorusGeometry(width * 0.36, 0.42, 8, 18, Math.PI);
    const arch = new THREE.Mesh(archGeo, this.mats.concrete);
    arch.position.set(x, topY - 2.6, z);
    arch.castShadow = true;
    arch.receiveShadow = true;
    this.levelRoot.add(arch);
  }

  _addSiloTower(x, baseY, z, radius = 3.8, height = 13) {
    const group = new THREE.Group();
    group.position.set(x, baseY, z);

    const bodyGeo = new THREE.CylinderGeometry(radius, radius, height, 24);
    const body = new THREE.Mesh(bodyGeo, this.mats.metal);
    body.position.y = height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;

    const roofGeo = new THREE.ConeGeometry(radius * 1.06, 2.8, 24);
    const roof = new THREE.Mesh(roofGeo, this.mats.metal);
    roof.position.y = height + 1.4;
    roof.castShadow = true;

    // Anillos de refuerzo oxidados
    for (let i = 1; i <= 3; i++) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(radius + 0.06, 0.08, 6, 24),
        this.mats.metal
      );
      band.rotation.x = Math.PI * 0.5;
      band.position.y = (height / 4) * i;
      group.add(band);
    }

    group.add(body, roof);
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

    // Viga metálica estructural inferior + guía ámbar superior
    const spineGeo = new THREE.BoxGeometry(0.6, 0.7, length);
    applyBoxWorldUVs(spineGeo, 0.6, 0.7, length, 2.6);
    const spine = new THREE.Mesh(spineGeo, this.mats.metal);
    spine.position.set(0, -thickness * 0.75, 0);
    mesh.add(spine);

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
      new THREE.CylinderGeometry(1.45, 1.65, 0.28, 24),
      this.mats.metal
    );
    base.position.copy(pos);
    base.receiveShadow = true;

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.32, 24),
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

    const beamGeo = new THREE.BoxGeometry(10.5, 0.75, 0.75);
    applyBoxWorldUVs(beamGeo, 10.5, 0.75, 0.75, 2.5);
    const beam = new THREE.Mesh(beamGeo, this.mats.metal);
    beam.position.copy(pivotPos);
    beam.castShadow = true;
    this.levelRoot.add(beam);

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
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 10, 28), this.amberGlowMat);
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

    const ledMat = new THREE.MeshStandardMaterial({
      color: '#ffb74d',
      emissive: '#ff6f00',
      emissiveIntensity: 2.0
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), ledMat);
    led.position.set(0.14, 0.98, 0.16);
    body.add(led);

    group.add(crate, body, antenna);
    this.levelRoot.add(group);
    data.radioLed = led;
  }

  _buildFinishMonolith(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const pillarGeo = new THREE.BoxGeometry(0.95, 6.4, 0.95);
    applyBoxWorldUVs(pillarGeo, 0.95, 6.4, 0.95, 2.5);

    const leftPillar = new THREE.Mesh(pillarGeo, this.mats.concrete);
    leftPillar.position.set(-2.2, 3.2, 0);
    leftPillar.castShadow = true;

    const rightPillar = leftPillar.clone();
    rightPillar.position.x = 2.2;

    const lintelGeo = new THREE.BoxGeometry(5.8, 0.95, 1.15);
    applyBoxWorldUVs(lintelGeo, 5.8, 0.95, 1.15, 2.5);
    const lintel = new THREE.Mesh(lintelGeo, this.mats.concrete);
    lintel.position.set(0, 6.5, 0);
    lintel.castShadow = true;

    const portalCore = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, 5.9),
      new THREE.MeshBasicMaterial({
        color: '#ffca6b',
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide
      })
    );
    portalCore.position.set(0, 3.0, 0);

    group.add(leftPillar, rightPillar, lintel, portalCore);
    this.levelRoot.add(group);
  }

  _buildValleyMeadowAndWheat(data, levelId) {
    const groundY = levelId === 3 ? -26 : -3.5;
    data.fallY = levelId === 3 ? -21 : -10.5;

    const meadowGeo = new THREE.PlaneGeometry(540, 540);
    const meadow = new THREE.Mesh(meadowGeo, this.mats.grass);
    meadow.rotation.x = -Math.PI * 0.5;
    meadow.position.set(0, groundY, -130);
    meadow.receiveShadow = true;
    this.levelRoot.add(meadow);

    // Colinas suaves en el horizonte
    const hillPositions = [
      [-95, groundY + 12, -230, 65],
      [85, groundY + 15, -250, 75],
      [-140, groundY + 10, -90, 55],
      [135, groundY + 11, -110, 58]
    ];
    hillPositions.forEach(([x, y, z, r]) => {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.55, 24), this.mats.grass);
      hill.position.set(x, y, z);
      this.levelRoot.add(hill);
    });

    // InstancedMesh de manojos cruzados de trigo 3D
    const stalkCount = levelId === 3 ? 2800 : 4500;
    const crossedGeo = createCrossedWheatGeometry();

    const wheatInstanced = new THREE.InstancedMesh(crossedGeo, this.vegetationMat, stalkCount);
    wheatInstanced.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < stalkCount; i++) {
      let wx = (Math.random() - 0.5) * 210;
      let wz = 20 - Math.random() * 290;
      let wy = groundY;

      if (levelId !== 3 && Math.abs(wx) < 9.5) {
        wx += wx >= 0 ? 10.5 : -10.5;
      }
      if (levelId === 3) {
        wy = 1.5;
        wx = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 65);
      }

      dummy.position.set(wx, wy, wz);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      const scale = 0.88 + Math.random() * 0.58;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      wheatInstanced.setMatrixAt(i, dummy.matrix);
    }
    wheatInstanced.instanceMatrix.needsUpdate = true;
    this.levelRoot.add(wheatInstanced);
  }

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

    this._addBox(data, { pos: [0, 3.2, -142], size: [8.4, 1.2, 26], trim: true });
    this._addAqueductArch(data, 0, 2.8, -142, 8.4);
    data.finishPos.set(0, 3.8, -151);

    // Silos industriales lejanos en el trigal
    this._addSiloTower(-24, -3.5, -55, 4.2, 15);
    this._addSiloTower(-32, -3.5, -62, 3.4, 12);
    this._addSiloTower(28, -3.5, -110, 4.5, 16);
  }

  // NIVEL 2: La Granja del Observatorio
  _buildLevel2ObservatoryFarm(data) {
    data.spawnPos.set(0, 1.0, 2);

    this._addBox(data, { pos: [0, 0.5, -10], size: [10, 1.1, 28], trim: true });

    // Granero viejo y pasarela hacia la válvula roja en el trigal
    this._addBox(data, { pos: [-11, -1.5, -14], size: [8, 0.8, 12], surface: 'grass' });
    this._addBox(data, { pos: [-12.5, 1.2, -14], size: [4.5, 4.8, 6.5], material: this.mats.metal });
    this._buildSecretRedValve(data, new THREE.Vector3(-12.5, 0.4, -10.2));

    this._addJumpPad(data, new THREE.Vector3(0, 1.1, -21), new THREE.Vector3(0, 13.8, -14.5));

    this._addBox(data, { pos: [0, 6.0, -42], size: [7.6, 1.1, 14], trim: true });
    this._addSiloTower(-16, -3.5, -42, 4.4, 14);
    this._addRelic(data, new THREE.Vector3(0, 7.8, -42), 1);

    this._addLightBridge(data, { pos: [0, 6.0, -59], size: [3.2, 0.25, 16] });

    this._addBox(data, { pos: [0, 6.2, -76], size: [7.2, 1.1, 12], trim: true });
    this._addBox(data, { pos: [8.5, 6.8, -76], size: [4.2, 0.85, 6], trim: true });
    this._addRelic(data, new THREE.Vector3(8.5, 8.4, -76), 2);

    this._addJumpPad(data, new THREE.Vector3(0, 6.8, -80), new THREE.Vector3(0, 14.5, -15.5));

    this._addBox(data, { pos: [0, 11.2, -104], size: [7.6, 1.1, 14], trim: true });
    this._addSiloTower(18, -3.5, -104, 4.8, 18);
    this._addRelic(data, new THREE.Vector3(0, 13.0, -104), 3);

    this._addLightBridge(data, { pos: [-3.5, 11.2, -121], size: [3.0, 0.25, 15] });
    this._addLightBridge(data, { pos: [3.2, 11.4, -138], size: [3.0, 0.25, 15] });
    this._addRelic(data, new THREE.Vector3(-3.5, 12.8, -121), 4);

    this._addBox(data, { pos: [0, 11.5, -160], size: [10.4, 1.2, 22], trim: true });
    data.finishPos.set(0, 12.1, -167);
  }

  _buildSecretRedValve(data, pos) {
    const group = new THREE.Group();
    group.position.copy(pos);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 14), this.mats.metal);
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
      spinTimer: 0
    };
  }

  // NIVEL 3: El Cañón de las Espigas
  _buildLevel3CanyonSurf(data) {
    data.spawnPos.set(0, 2.0, 2);

    // Paredes rocosas/concreto del cañón a ambos lados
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

    this._addBox(data, { pos: [0, -2.2, -195], size: [9.4, 1.2, 24], trim: true });
    data.finishPos.set(0, -1.6, -203);
  }

  update(dt, elapsedTime, playerPos, radioSpeaking = false) {
    if (!this.currentData) return;

    if (this.vegetationMat?.userData?.uTime) {
      this.vegetationMat.userData.uTime.value = elapsedTime;
      if (playerPos) {
        this.vegetationMat.userData.uPlayerPos.value.copy(playerPos);
      }
    }

    if (this.currentData.radioLed) {
      const pulse = radioSpeaking
        ? 1.5 + Math.sin(elapsedTime * 22) * 1.4
        : 0.8 + Math.sin(elapsedTime * 3) * 0.4;
      this.currentData.radioLed.material.emissiveIntensity = pulse;
    }

    for (const relic of this.currentData.relics) {
      if (relic.collected) continue;
      relic.mesh.rotation.y = elapsedTime * 2.1 + relic.index;
      relic.halo.rotation.x = elapsedTime * 1.7;
    }

    for (const pad of this.currentData.jumpPads) {
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt);
      pad.ring.position.y = pad.position.y + 0.04 + Math.sin(elapsedTime * 5) * 0.04;
    }

    for (const bridge of this.currentData.lightBridges) {
      if (!bridge.triggered) continue;
      bridge.timer += dt;
      if (bridge.timer < 2.6) {
        if (bridge.timer > 1.7) {
          bridge.mesh.material.opacity = 0.25 + Math.abs(Math.sin(elapsedTime * 24)) * 0.55;
        }
      } else if (bridge.timer < 5.0) {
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

    if (this.currentData.valve && this.currentData.valve.spinTimer > 0) {
      this.currentData.valve.spinTimer = Math.max(0, this.currentData.valve.spinTimer - dt);
      this.currentData.valve.wheel.rotation.z += dt * 9;
    }
  }
}