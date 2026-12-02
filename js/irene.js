import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function createDetailedFaceTexture(baseSkinTex) {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f4ded0';
  ctx.fillRect(0, 0, w, h);

  if (baseSkinTex && baseSkinTex.image) {
    ctx.save();
    ctx.globalAlpha = 0.68;
    ctx.drawImage(baseSkinTex.image, 0, 0, w, h);
    ctx.restore();
  }

  const faceCenterX = w * 0.25;
  const eyeY = h * 0.485;

  const ambientGrad = ctx.createRadialGradient(faceCenterX, eyeY + 18, 28, faceCenterX, eyeY + 18, 215);
  ambientGrad.addColorStop(0, 'rgba(255, 243, 235, 0.36)');
  ambientGrad.addColorStop(0.65, 'rgba(242, 208, 190, 0.14)');
  ambientGrad.addColorStop(1, 'rgba(198, 152, 134, 0.36)');
  ctx.fillStyle = ambientGrad;
  ctx.fillRect(0, 0, w, h);

  const drawBlush = (bx, by, rx, ry, alpha) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    g.addColorStop(0, `rgba(226, 134, 128, ${alpha})`);
    g.addColorStop(1, 'rgba(226, 134, 128, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawBlush(faceCenterX - 36, eyeY + 32, 23, 12, 0.24);
  drawBlush(faceCenterX + 36, eyeY + 32, 23, 12, 0.24);
  drawBlush(faceCenterX, eyeY + 25, 11, 7, 0.14);

  const freckles = [
    [-34, 24, 1.3], [-28, 28, 1.0], [-40, 29, 1.1], [-22, 23, 0.9], [-31, 34, 1.2],
    [-44, 25, 0.9], [-16, 26, 1.0], [-25, 31, 0.8], [-37, 21, 1.1], [-19, 30, 0.9],
    [34, 24, 1.3], [28, 28, 1.0], [40, 29, 1.1], [22, 23, 0.9], [31, 34, 1.2],
    [44, 25, 0.9], [16, 26, 1.0], [25, 31, 0.8], [37, 21, 1.1], [19, 30, 0.9],
    [-6, 22, 1.0], [5, 24, 1.1], [-2, 27, 0.9], [8, 20, 0.8], [-9, 26, 0.9]
  ];
  freckles.forEach(([dx, dy, r]) => {
    ctx.fillStyle = 'rgba(166, 108, 82, 0.36)';
    ctx.beginPath();
    ctx.arc(faceCenterX + dx, eyeY + dy, r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = 'rgba(115, 72, 56, 0.55)';
  ctx.beginPath();
  ctx.arc(faceCenterX - 42, eyeY + 41, 1.6, 0, Math.PI * 2);
  ctx.fill();

  const drawBlueEye = (cx, cy, dir) => {
    ctx.save();
    ctx.translate(cx, cy);

    ctx.fillStyle = 'rgba(148, 104, 92, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, -4, 22, 13, dir * -0.06, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-20, 1);
    ctx.quadraticCurveTo(0, -15, 20, 2);
    ctx.quadraticCurveTo(0, 13, -20, 1);
    ctx.closePath();

    const scleraGrad = ctx.createLinearGradient(0, -12, 0, 11);
    scleraGrad.addColorStop(0, '#dce0ea');
    scleraGrad.addColorStop(0.35, '#fcfbfa');
    scleraGrad.addColorStop(1, '#f0ece8');
    ctx.fillStyle = scleraGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    const irisX = dir * -1.1;
    const irisY = 0.5;
    const irisR = 10.4;
    const irisGrad = ctx.createRadialGradient(irisX, irisY + 2, 1.8, irisX, irisY, irisR);
    irisGrad.addColorStop(0, '#0f2544');
    irisGrad.addColorStop(0.42, '#2563a6');
    irisGrad.addColorStop(0.76, '#5ea8e6');
    irisGrad.addColorStop(1, '#183a66');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(irisX, irisY, irisR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 255, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(irisX, irisY, 5.3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0d111a';
    ctx.beginPath();
    ctx.arc(irisX, irisY, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(irisX - 3.2, irisY - 3.4, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(225, 245, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(irisX + 3.4, irisY + 3.0, 1.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.strokeStyle = '#261c1a';
    ctx.lineWidth = 3.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-21, 1.5);
    ctx.quadraticCurveTo(0, -15.5, 21.5, 2.5);
    ctx.stroke();

    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(dir * 19, 1.5);
    ctx.lineTo(dir * 24.5, -2.5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(120, 78, 68, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-15, 5.5);
    ctx.quadraticCurveTo(0, 12.5, 15, 5.5);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-16, -9.5);
    ctx.quadraticCurveTo(0, -18.5, 16, -9.5);
    ctx.stroke();

    ctx.restore();
  };

  drawBlueEye(faceCenterX - 27, eyeY, -1);
  drawBlueEye(faceCenterX + 27, eyeY, 1);

  const drawEyebrow = (bx, by, dir) => {
    ctx.save();
    ctx.strokeStyle = '#9c7944';
    ctx.lineWidth = 2.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - dir * 18, by + 2);
    ctx.quadraticCurveTo(bx, by - 4.5, bx + dir * 19, by + 3.5);
    ctx.stroke();
    ctx.restore();
  };
  drawEyebrow(faceCenterX - 27, eyeY - 19, -1);
  drawEyebrow(faceCenterX + 27, eyeY - 19, 1);

  const noseY = eyeY + 32;
  const noseGrad = ctx.createRadialGradient(faceCenterX, noseY, 1, faceCenterX, noseY, 13);
  noseGrad.addColorStop(0, 'rgba(255, 246, 240, 0.58)');
  noseGrad.addColorStop(0.6, 'rgba(204, 150, 130, 0.22)');
  noseGrad.addColorStop(1, 'rgba(204, 150, 130, 0)');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.arc(faceCenterX, noseY, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(138, 86, 72, 0.42)';
  ctx.beginPath();
  ctx.ellipse(faceCenterX - 5, noseY + 4, 2.2, 1.1, 0.2, 0, Math.PI * 2);
  ctx.ellipse(faceCenterX + 5, noseY + 4, 2.2, 1.1, -0.2, 0, Math.PI * 2);
  ctx.fill();

  const mouthY = eyeY + 60;
  ctx.fillStyle = '#cf7f78';
  ctx.beginPath();
  ctx.moveTo(faceCenterX - 16.5, mouthY);
  ctx.quadraticCurveTo(faceCenterX - 6, mouthY - 5.2, faceCenterX, mouthY - 3.0);
  ctx.quadraticCurveTo(faceCenterX + 6, mouthY - 5.2, faceCenterX + 16.5, mouthY);
  ctx.quadraticCurveTo(faceCenterX, mouthY + 1.4, faceCenterX - 16.5, mouthY);
  ctx.fill();

  const lipGrad = ctx.createLinearGradient(0, mouthY, 0, mouthY + 9);
  lipGrad.addColorStop(0, '#de9088');
  lipGrad.addColorStop(0.6, '#e8a29a');
  lipGrad.addColorStop(1, 'rgba(222, 144, 136, 0.1)');
  ctx.fillStyle = lipGrad;
  ctx.beginPath();
  ctx.moveTo(faceCenterX - 14.5, mouthY + 0.5);
  ctx.quadraticCurveTo(faceCenterX, mouthY + 10.2, faceCenterX + 14.5, mouthY + 0.5);
  ctx.fill();

  ctx.strokeStyle = 'rgba(132, 68, 66, 0.6)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(faceCenterX - 16.5, mouthY);
  ctx.quadraticCurveTo(faceCenterX, mouthY + 1.5, faceCenterX + 16.5, mouthY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 245, 242, 0.48)';
  ctx.beginPath();
  ctx.ellipse(faceCenterX, mouthY + 4.0, 5.8, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHairStrandTexture(baseHairTex) {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#b58d46');
  baseGrad.addColorStop(0.28, '#e3be68');
  baseGrad.addColorStop(0.68, '#f6dc8b');
  baseGrad.addColorStop(1, '#d6af58');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  if (baseHairTex && baseHairTex.image) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.drawImage(baseHairTex.image, 0, 0, w, h);
    ctx.restore();
  }

  for (let i = 0; i < 680; i++) {
    const x = Math.random() * w;
    const width = 1 + Math.random() * 2.5;
    const isHighlight = i % 3 === 0;
    ctx.strokeStyle = isHighlight
      ? `rgba(255, 249, 214, ${0.18 + Math.random() * 0.26})`
      : `rgba(126, 92, 38, ${0.12 + Math.random() * 0.20})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + (Math.random() - 0.5) * 12,
      h * 0.33,
      x + (Math.random() - 0.5) * 12,
      h * 0.66,
      x + (Math.random() - 0.5) * 7,
      h
    );
    ctx.stroke();
  }

  const specGrad = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.45);
  specGrad.addColorStop(0, 'rgba(255, 252, 232, 0)');
  specGrad.addColorStop(0.5, 'rgba(255, 252, 232, 0.38)');
  specGrad.addColorStop(1, 'rgba(255, 252, 232, 0)');
  ctx.fillStyle = specGrad;
  ctx.fillRect(0, h * 0.18, w, h * 0.27);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const distCenter = Math.abs(u - 0.5) * 2.0;
      const strandJagged = Math.sin(u * 44.0) * 0.12 + Math.cos(u * 98.0) * 0.06;
      const maxWidth = (1.0 - Math.pow(v, 1.32) * 0.74) + strandJagged * v;
      const idx = (y * w + x) * 4;
      d[idx + 3] = distCenter < maxWidth ? 255 : 0;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDetailedCoatTextures(baseCoatTex) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2d2b28';
  ctx.fillRect(0, 0, size, size);

  if (baseCoatTex && baseCoatTex.image) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.drawImage(baseCoatTex.image, 0, 0, size, size);
    ctx.restore();
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(185, 165, 130, 0.28)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.strokeRect(24, 24, size - 48, size - 48);
  ctx.setLineDash([]);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  return map;
}

function createHairRibbonGeometry(points, widthBase = 0.055, widthTip = 0.006, archAmount = 0.012, segments = 16) {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions = [];
  const uvs = [];
  const indices = [];

  const tangent = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tangent).normalize();

    side.crossVectors(tangent, up);
    if (side.lengthSq() < 0.0001) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    normal.crossVectors(side, tangent).normalize();

    const halfW = THREE.MathUtils.lerp(widthBase, widthTip, Math.pow(t, 0.8)) * 0.5;
    const arch = archAmount * (1.0 - t * 0.7);

    const pLeft = pt.clone().addScaledVector(side, -halfW);
    const pMid = pt.clone().addScaledVector(normal, arch);
    const pRight = pt.clone().addScaledVector(side, halfW);

    positions.push(pLeft.x, pLeft.y, pLeft.z);
    positions.push(pMid.x, pMid.y, pMid.z);
    positions.push(pRight.x, pRight.y, pRight.z);

    uvs.push(0.0, 1.0 - t);
    uvs.push(0.5, 1.0 - t);
    uvs.push(1.0, 1.0 - t);

    if (i < segments) {
      const row0 = i * 3;
      const row1 = (i + 1) * 3;
      indices.push(row0, row1, row0 + 1);
      indices.push(row0 + 1, row1, row1 + 1);
      indices.push(row0 + 1, row1 + 1, row0 + 2);
      indices.push(row0 + 2, row1 + 1, row1 + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHeadGeometry() {
  const geo = new THREE.SphereGeometry(0.114, 48, 40);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    v.x *= 0.87;
    v.z *= 0.96;

    if (v.y < 0) {
      const t = Math.min(1, Math.abs(v.y) / 0.114);
      v.x *= 1.0 - t * 0.36;
      if (v.z > 0) {
        v.z *= 1.0 - t * 0.15;
        v.y -= t * 0.015;
      } else {
        v.z *= 1.0 - t * 0.30;
      }
    }

    if (v.z > 0.08 && Math.abs(v.x) < 0.022 && v.y > -0.025 && v.y < 0.015) {
      const noseFactor = (1.0 - Math.abs(v.x) / 0.022) * Math.sin(((v.y + 0.025) / 0.04) * Math.PI);
      v.z += noseFactor * 0.013;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

export class IreneCharacter {
  constructor(scene, renderer, textureBank, sound) {
    this.scene = scene;
    this.renderer = renderer;
    this.textureBank = textureBank;
    this.mats = textureBank.materials;
    this.sound = sound;

    this.isThirdPerson = false;

    this.knifeState = 'idle';
    this.knifeAnimTime = 0;
    this.inspectHoldActive = false;

    this.swayOffset = new THREE.Vector2();
    this.bobPhase = 0;
    this.stridePhase = 0;

    this._buildUpgradedCharacterMaterials();
    this._buildThirdPersonModel();
    this._buildFirstPersonViewmodel();
    this._tryLoadOptionalExternalGLB();
    this.setThirdPerson(false);
  }

  _buildUpgradedCharacterMaterials() {
    const faceTex = createDetailedFaceTexture(this.textureBank.textures.skin);
    const hairStrandTex = createHairStrandTexture(this.textureBank.textures.hair);
    const coatDetailTex = createDetailedCoatTextures(this.textureBank.textures.coat);

    this.faceMat = new THREE.MeshPhysicalMaterial({
      map: faceTex,
      roughness: 0.55,
      metalness: 0.0,
      sheen: 0.38,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color('#ffd0c2')
    });

    this.bodySkinMat = new THREE.MeshPhysicalMaterial({
      map: this.textureBank.textures.skin,
      color: new THREE.Color('#f7e4d7'),
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color('#ffd0c2')
    });

    this.hairCardMat = new THREE.MeshPhysicalMaterial({
      map: hairStrandTex,
      alphaTest: 0.32,
      side: THREE.DoubleSide,
      roughness: 0.36,
      metalness: 0.06,
      sheen: 0.68,
      sheenRoughness: 0.34,
      sheenColor: new THREE.Color('#fff5c8')
    });

    this.coatDetailMat = new THREE.MeshPhysicalMaterial({
      map: coatDetailTex,
      normalMap: this.textureBank.normals.coat || null,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.78,
      metalness: 0.08,
      sheen: 0.45,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color('#7a7064')
    });

    this.leatherMat = new THREE.MeshPhysicalMaterial({
      map: this.textureBank.textures.gloves,
      normalMap: this.textureBank.normals.gloves || null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.42,
      metalness: 0.12,
      clearcoat: 0.28,
      clearcoatRoughness: 0.45
    });

    this.brassMat = new THREE.MeshStandardMaterial({
      color: '#e0ad48',
      roughness: 0.24,
      metalness: 0.92
    });
  }

  _tryLoadOptionalExternalGLB() {
    const loader = new GLTFLoader();
    loader.load(
      './assets/models/irene.glb',
      (gltf) => {
        const customModel = gltf.scene;
        customModel.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        while (this.thirdPersonRoot.children.length > 0) {
          this.thirdPersonRoot.remove(this.thirdPersonRoot.children[0]);
        }
        this.thirdPersonRoot.add(this.faceFillLight, customModel);
        this.externalGLBLoaded = true;
      },
      undefined,
      () => {}
    );
  }

  _buildThirdPersonModel() {
    this.thirdPersonRoot = new THREE.Group();

    this.faceFillLight = new THREE.PointLight('#ffe0b2', 0.78, 3.0);
    this.faceFillLight.position.set(0.28, 1.62, 0.72);
    this.thirdPersonRoot.add(this.faceFillLight);

    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.set(0, 0.93, 0);

    const torsoPoints = [
      new THREE.Vector2(0.114, 0.00),
      new THREE.Vector2(0.124, 0.05),
      new THREE.Vector2(0.096, 0.16),
      new THREE.Vector2(0.106, 0.25),
      new THREE.Vector2(0.134, 0.35),
      new THREE.Vector2(0.140, 0.43),
      new THREE.Vector2(0.064, 0.49)
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPoints, 36), this.coatDetailMat);
    torsoMesh.scale.set(1.20, 1.0, 0.80);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.torsoPivot.add(torsoMesh);

    const innerShirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.074, 0.22, 20, 1, false, -0.52, 1.04),
      this.mats.pants
    );
    innerShirt.position.set(0, 0.37, 0.066);
    innerShirt.rotation.x = -0.14;
    this.torsoPivot.add(innerShirt);

    const lapelShape = new THREE.Shape();
    lapelShape.moveTo(0, 0);
    lapelShape.lineTo(0.056, 0.095);
    lapelShape.lineTo(0.030, 0.225);
    lapelShape.lineTo(-0.012, 0.195);
    lapelShape.closePath();

    const lapelGeo = new THREE.ExtrudeGeometry(lapelShape, {
      depth: 0.011,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 3
    });

    const leftLapel = new THREE.Mesh(lapelGeo, this.coatDetailMat);
    leftLapel.position.set(0.012, 0.25, 0.099);
    leftLapel.rotation.set(-0.18, 0.22, -0.14);
    leftLapel.castShadow = true;

    const rightLapel = new THREE.Mesh(lapelGeo, this.coatDetailMat);
    rightLapel.scale.x = -1;
    rightLapel.position.set(-0.012, 0.25, 0.099);
    rightLapel.rotation.set(-0.18, -0.22, 0.14);
    rightLapel.castShadow = true;
    this.torsoPivot.add(leftLapel, rightLapel);

    const doubleCoatMat = this.coatDetailMat.clone();
    doubleCoatMat.side = THREE.DoubleSide;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.070, 0.072, 28, 1, true, 0.45, Math.PI * 1.72),
      doubleCoatMat
    );
    collar.position.set(0, 0.494, -0.005);
    collar.rotation.x = 0.08;
    collar.castShadow = true;
    this.torsoPivot.add(collar);

    [-1, 1].forEach((side) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.012, 0.032), this.coatDetailMat);
      strap.position.set(side * 0.132, 0.452, 0);
      strap.rotation.z = -side * 0.24;
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.016, 12), this.brassMat);
      btn.position.set(side * 0.102, 0.459, 0);
      this.torsoPivot.add(strap, btn);

      for (let b = 0; b < 2; b++) {
        const frontBtn = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 8), this.brassMat);
        frontBtn.position.set(side * 0.032, 0.21 + b * 0.065, 0.104);
        this.torsoPivot.add(frontBtn);
      }
    });

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.015, 12, 32), this.leatherMat);
    belt.rotation.x = Math.PI * 0.5;
    belt.scale.set(1.16, 0.84, 1);
    belt.position.set(0, 0.155, 0);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.034, 0.015), this.brassMat);
    buckle.position.set(0, 0.155, 0.100);

    const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.052), this.leatherMat);
    pouchL.position.set(-0.138, 0.135, 0.01);
    const pouchR = pouchL.clone();
    pouchR.position.x = 0.138;
    this.torsoPivot.add(belt, buckle, pouchL, pouchR);

    this.coatLeftTail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.120, 0.180, 0.42, 20, 1, true, 0.25, 1.35),
      doubleCoatMat
    );
    this.coatLeftTail.scale.set(1.18, 1, 0.86);
    this.coatLeftTail.position.set(0, -0.06, 0);
    this.coatLeftTail.castShadow = true;

    this.coatRightTail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.120, 0.180, 0.42, 20, 1, true, -1.60, 1.35),
      doubleCoatMat
    );
    this.coatRightTail.scale.set(1.18, 1, 0.86);
    this.coatRightTail.position.set(0, -0.06, 0);
    this.coatRightTail.castShadow = true;

    this.coatBackTail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.120, 0.190, 0.44, 24, 1, true, 1.65, 2.98),
      doubleCoatMat
    );
    this.coatBackTail.scale.set(1.18, 1, 0.88);
    this.coatBackTail.position.set(0, -0.07, 0);
    this.coatBackTail.castShadow = true;

    this.torsoPivot.add(this.coatLeftTail, this.coatRightTail, this.coatBackTail);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.09, 20), this.bodySkinMat);
    neck.position.set(0, 0.51, 0.005);
    this.torsoPivot.add(neck);

    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.625, 0.012);

    const headMesh = new THREE.Mesh(createSculptedHeadGeometry(), this.faceMat);
    headMesh.castShadow = true;
    this.headPivot.add(headMesh);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), this.bodySkinMat);
      ear.scale.set(0.42, 1.15, 0.72);
      ear.position.set(side * 0.096, -0.004, -0.006);
      this.headPivot.add(ear);
    });

    const hairCrownMat = new THREE.MeshPhysicalMaterial({
      map: this.textureBank.textures.hair,
      color: new THREE.Color('#f7df94'),
      roughness: 0.42,
      metalness: 0.05,
      sheen: 0.55,
      sheenColor: new THREE.Color('#fff5c8')
    });

    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.119, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.65),
      hairCrownMat
    );
    hairCrown.scale.set(0.94, 1.03, 1.03);
    hairCrown.position.set(0, 0.014, -0.012);
    hairCrown.rotation.x = -0.22;
    hairCrown.castShadow = true;
    this.headPivot.add(hairCrown);

    const frontBangs = [
      {
        pts: [
          new THREE.Vector3(-0.01, 0.112, 0.055),
          new THREE.Vector3(0.038, 0.082, 0.104),
          new THREE.Vector3(0.070, 0.034, 0.096)
        ],
        wb: 0.068,
        wt: 0.008
      },
      {
        pts: [
          new THREE.Vector3(-0.025, 0.114, 0.052),
          new THREE.Vector3(0.006, 0.076, 0.110),
          new THREE.Vector3(0.030, 0.030, 0.106)
        ],
        wb: 0.062,
        wt: 0.006
      },
      {
        pts: [
          new THREE.Vector3(-0.035, 0.110, 0.050),
          new THREE.Vector3(-0.058, 0.074, 0.098),
          new THREE.Vector3(-0.080, 0.028, 0.085)
        ],
        wb: 0.064,
        wt: 0.008
      }
    ];

    frontBangs.forEach((b) => {
      const card = new THREE.Mesh(
        createHairRibbonGeometry(b.pts, b.wb, b.wt, 0.012, 14),
        this.hairCardMat
      );
      this.headPivot.add(card);
    });

    this.shortHairGroup = new THREE.Group();
    const bobLayers = [
      {
        pts: [
          new THREE.Vector3(-0.065, 0.095, 0.025),
          new THREE.Vector3(-0.104, 0.022, 0.052),
          new THREE.Vector3(-0.100, -0.048, 0.062),
          new THREE.Vector3(-0.076, -0.102, 0.052)
        ],
        wb: 0.066,
        wt: 0.007
      },
      {
        pts: [
          new THREE.Vector3(0.065, 0.095, 0.025),
          new THREE.Vector3(0.104, 0.022, 0.052),
          new THREE.Vector3(0.100, -0.048, 0.062),
          new THREE.Vector3(0.076, -0.102, 0.052)
        ],
        wb: 0.066,
        wt: 0.007
      },
      {
        pts: [
          new THREE.Vector3(-0.062, 0.098, -0.015),
          new THREE.Vector3(-0.114, 0.024, -0.005),
          new THREE.Vector3(-0.110, -0.046, 0.006),
          new THREE.Vector3(-0.084, -0.098, 0.012)
        ],
        wb: 0.078,
        wt: 0.009
      },
      {
        pts: [
          new THREE.Vector3(0.062, 0.098, -0.015),
          new THREE.Vector3(0.114, 0.024, -0.005),
          new THREE.Vector3(0.110, -0.046, 0.006),
          new THREE.Vector3(0.084, -0.098, 0.012)
        ],
        wb: 0.078,
        wt: 0.009
      },
      {
        pts: [
          new THREE.Vector3(-0.052, 0.095, -0.058),
          new THREE.Vector3(-0.096, 0.020, -0.068),
          new THREE.Vector3(-0.088, -0.048, -0.062),
          new THREE.Vector3(-0.060, -0.096, -0.048)
        ],
        wb: 0.082,
        wt: 0.010
      },
      {
        pts: [
          new THREE.Vector3(0.052, 0.095, -0.058),
          new THREE.Vector3(0.096, 0.020, -0.068),
          new THREE.Vector3(0.088, -0.048, -0.062),
          new THREE.Vector3(0.060, -0.096, -0.048)
        ],
        wb: 0.082,
        wt: 0.010
      },
      {
        pts: [
          new THREE.Vector3(-0.025, 0.096, -0.082),
          new THREE.Vector3(-0.042, 0.018, -0.106),
          new THREE.Vector3(-0.036, -0.052, -0.096),
          new THREE.Vector3(-0.022, -0.098, -0.074)
        ],
        wb: 0.084,
        wt: 0.010
      },
      {
        pts: [
          new THREE.Vector3(0.025, 0.096, -0.082),
          new THREE.Vector3(0.042, 0.018, -0.106),
          new THREE.Vector3(0.036, -0.052, -0.096),
          new THREE.Vector3(0.022, -0.098, -0.074)
        ],
        wb: 0.084,
        wt: 0.010
      },
      {
        pts: [
          new THREE.Vector3(0.0, 0.098, -0.088),
          new THREE.Vector3(0.0, 0.016, -0.116),
          new THREE.Vector3(0.0, -0.055, -0.104),
          new THREE.Vector3(0.0, -0.102, -0.078)
        ],
        wb: 0.086,
        wt: 0.010
      }
    ];

    bobLayers.forEach((layer) => {
      const ribbon = new THREE.Mesh(
        createHairRibbonGeometry(layer.pts, layer.wb, layer.wt, 0.015, 16),
        this.hairCardMat
      );
      this.shortHairGroup.add(ribbon);
    });

    this.headPivot.add(this.shortHairGroup);
    this.torsoPivot.add(this.headPivot);

    this.leftArmPivot = this._createArmRig(-1, false);
    this.rightArmPivot = this._createArmRig(1, true);
    this.torsoPivot.add(this.leftArmPivot.root, this.rightArmPivot.root);

    this.thirdPersonRoot.add(this.torsoPivot);

    this.leftLegPivot = this._createLegRig(-1);
    this.rightLegPivot = this._createLegRig(1);
    this.thirdPersonRoot.add(this.leftLegPivot.root, this.rightLegPivot.root);

    this.scene.add(this.thirdPersonRoot);
  }

  _createArmRig(side, withKnife = false) {
    const root = new THREE.Group();
    root.position.set(side * 0.180, 0.415, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.050, 20, 16), this.coatDetailMat);
    shoulder.castShadow = true;
    root.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.25, 20), this.coatDetailMat);
    upperArm.position.y = -0.125;
    upperArm.castShadow = true;
    root.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.25, 0);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 14), this.coatDetailMat);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.030, 0.19, 20), this.coatDetailMat);
    forearm.position.y = -0.095;
    forearm.castShadow = true;

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.043, 0.042, 20), this.coatDetailMat);
    cuff.position.y = -0.17;
    cuff.castShadow = true;

    const glovePalm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.066, 0.052), this.leatherMat);
    glovePalm.position.set(0, -0.22, 0.005);
    glovePalm.castShadow = true;

    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.044), this.bodySkinMat);
    fingers.position.set(0, -0.26, 0.006);

    elbow.add(elbowCap, forearm, cuff, glovePalm, fingers);

    if (withKnife) {
      const tpKnife = new THREE.Group();
      tpKnife.position.set(0, -0.245, 0.025);
      tpKnife.rotation.set(0.35, 0.2, 0.15);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.12, 0.019), this.leatherMat);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.13, 0.024), this.mats.knife);
      blade.position.set(0, 0.115, 0.006);
      tpKnife.add(handle, blade);
      elbow.add(tpKnife);
    }

    root.add(elbow);
    return { root, elbow };
  }

  _createLegRig(side) {
    const root = new THREE.Group();
    root.position.set(side * 0.086, 0.93, 0);

    const thighPoints = [
      new THREE.Vector2(0.052, -0.42),
      new THREE.Vector2(0.064, -0.24),
      new THREE.Vector2(0.076, -0.06),
      new THREE.Vector2(0.070, 0.02)
    ];
    const thigh = new THREE.Mesh(new THREE.LatheGeometry(thighPoints, 24), this.mats.pants);
    thigh.scale.set(0.95, 1.0, 1.05);
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    root.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.051, 18, 14), this.mats.pants);
    knee.add(kneeCap);

    const calfPoints = [
      new THREE.Vector2(0.042, -0.22),
      new THREE.Vector2(0.053, -0.10),
      new THREE.Vector2(0.051, 0.0)
    ];
    const calf = new THREE.Mesh(new THREE.LatheGeometry(calfPoints, 22), this.mats.pants);
    calf.castShadow = true;
    knee.add(calf);

    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.045, 0.21, 22), this.leatherMat);
    bootShaft.position.set(0, -0.31, 0);
    bootShaft.castShadow = true;

    const bootStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.022, 22), this.leatherMat);
    bootStrap.position.set(0, -0.24, 0);
    const bootBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.024, 0.020), this.brassMat);
    bootBuckle.position.set(side * 0.050, -0.24, 0);

    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.066, 0.202), this.leatherMat);
    bootFoot.position.set(0, -0.435, 0.042);
    bootFoot.castShadow = true;

    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 12), this.leatherMat);
    bootToe.scale.set(1.0, 0.72, 1.15);
    bootToe.position.set(0, -0.438, 0.132);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.022, 0.232), this.mats.metal);
    sole.position.set(0, -0.474, 0.046);

    knee.add(bootShaft, bootStrap, bootBuckle, bootFoot, bootToe, sole);
    root.add(knee);

    return { root, knee };
  }

  _buildFirstPersonViewmodel() {
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.03,
      5.0
    );

    const hemi = new THREE.HemisphereLight('#ffe0b2', '#3d2514', 1.5);
    const keyLight = new THREE.DirectionalLight('#ffb74d', 2.8);
    keyLight.position.set(-1.5, 2.2, 1.4);
    const rimLight = new THREE.DirectionalLight('#ffd599', 1.6);
    rimLight.position.set(1.2, -0.5, -1.6);
    this.viewmodelScene.add(hemi, keyLight, rimLight);

    this.viewmodelGroup = new THREE.Group();
    this.viewmodelGroup.position.set(0.24, -0.24, -0.44);
    this.viewmodelScene.add(this.viewmodelGroup);

    const rightArm = new THREE.Group();
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.064, 0.44, 24), this.coatDetailMat);
    sleeve.rotation.set(1.28, 0.1, -0.22);
    sleeve.position.set(0.06, -0.07, 0.17);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.032, 24), this.coatDetailMat);
    cuff.rotation.copy(sleeve.rotation);
    cuff.position.set(0.025, -0.015, 0.035);

    const wristStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.026, 20), this.leatherMat);
    wristStrap.rotation.copy(sleeve.rotation);
    wristStrap.position.set(0.014, -0.006, 0.012);

    const palmGeo = new THREE.BoxGeometry(0.066, 0.040, 0.096, 4, 4, 4);
    const palm = new THREE.Mesh(palmGeo, this.leatherMat);
    palm.position.set(0, 0.005, -0.02);

    for (let k = 0; k < 4; k++) {
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), this.leatherMat);
      knuckle.scale.set(1.2, 0.85, 1.0);
      knuckle.position.set(-0.022 + k * 0.015, 0.024, -0.048);
      rightArm.add(knuckle);
    }

    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0125, 0.055, 14), this.bodySkinMat);
    thumb.rotation.set(0.7, 0.2, 0.65);
    thumb.position.set(-0.038, 0.022, -0.032);

    rightArm.add(sleeve, cuff, wristStrap, palm, thumb);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0092, 0.048, 12), this.bodySkinMat);
      finger.rotation.z = Math.PI * 0.5;
      finger.position.set(0.016, 0.004 - f * 0.005, -0.058 + f * 0.018);
      rightArm.add(finger);
    }
    this.viewmodelGroup.add(rightArm);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.56, -0.10, 0.08);
    const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.42, 24), this.coatDetailMat);
    leftSleeve.rotation.set(1.2, -0.15, 0.28);
    leftSleeve.position.set(-0.04, -0.06, 0.15);
    const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.038, 0.090), this.leatherMat);
    leftGlove.rotation.y = -0.35;
    leftGlove.position.set(0.02, 0.01, -0.02);
    leftArm.add(leftSleeve, leftGlove);
    this.viewmodelGroup.add(leftArm);

    this.knifePivot = new THREE.Group();
    this.knifePivot.position.set(-0.005, 0.036, -0.038);
    this.knifePivot.rotation.set(0.15, -0.18, -0.12);

    this.biteHandle = new THREE.Group();
    const biteMesh = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.017, 0.126), this.leatherMat);
    biteMesh.position.set(0, 0, 0.058);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.011, 0.022), this.brassMat);
    latch.position.set(0, 0, 0.125);
    this.biteHandle.add(biteMesh, latch);
    this.biteHandle.position.set(0.01, 0, 0);

    this.safeHandle = new THREE.Group();
    const safeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.017, 0.126), this.leatherMat);
    safeMesh.position.set(0, 0, 0.058);
    this.safeHandle.add(safeMesh);
    this.safeHandle.position.set(-0.01, 0, 0);

    this.blade = new THREE.Group();
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.009);
    bladeShape.lineTo(0.116, -0.007);
    bladeShape.lineTo(0.140, 0.0);
    bladeShape.lineTo(0.116, 0.009);
    bladeShape.lineTo(0, 0.009);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.0035,
      bevelEnabled: true,
      bevelThickness: 0.0012,
      bevelSize: 0.0012,
      bevelSegments: 3
    });
    const bladeMesh = new THREE.Mesh(bladeGeo, this.mats.knife);
    bladeMesh.rotation.y = Math.PI * 0.5;
    bladeMesh.position.set(-0.002, 0, 0.004);
    this.blade.add(bladeMesh);

    const rivetGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 0.022, 16);
    rivetGeo.rotateZ(Math.PI * 0.5);
    const rivet1 = new THREE.Mesh(rivetGeo, this.brassMat);
    rivet1.position.set(0.01, 0, 0);
    const rivet2 = new THREE.Mesh(rivetGeo, this.brassMat);
    rivet2.position.set(-0.01, 0, 0);

    this.knifePivot.add(this.biteHandle, this.safeHandle, this.blade, rivet1, rivet2);
    this.viewmodelGroup.add(this.knifePivot);
  }

  setThirdPerson(enabled) {
    this.isThirdPerson = Boolean(enabled);
    this.thirdPersonRoot.visible = this.isThirdPerson;
    this.viewmodelGroup.visible = !this.isThirdPerson;
  }

  triggerQuickDraw() {
    this.knifeState = 'draw';
    this.knifeAnimTime = 0;
    this.sound?.playKnifeSpin(1.1);
  }

  triggerKnifeSlash() {
    this.knifeState = 'slash';
    this.knifeAnimTime = 0;
    this.sound?.playKnifeSpin(1.45);
  }

  triggerKnifeInspect(isRepeat = false) {
    if (isRepeat) {
      this.inspectHoldActive = true;
      if (this.knifeState !== 'inspect_loop') {
        this.knifeState = 'inspect_loop';
        this.knifeAnimTime = 0;
      }
      return;
    }

    if (this.knifeState === 'idle' || this.knifeState === 'draw') {
      this.knifeState = 'inspect_quick';
      this.knifeAnimTime = 0;
      this.sound?.playKnifeSpin(1.0);
    }
  }

  releaseKnifeInspect() {
    this.inspectHoldActive = false;
    if (this.knifeState === 'inspect_loop') {
      this.knifeState = 'idle';
      this.knifeAnimTime = 0;
    }
  }

  triggerImpulseFlourish() {
    this.knifeState = 'flourish';
    this.knifeAnimTime = 0;
    this.sound?.playKnifeSpin(1.35);
    setTimeout(() => this.sound?.playKnifeSpin(1.5), 180);
  }

  update(dt, elapsedTime, state, lookDelta) {
    const { position, yaw, pitch, roll, speed, grounded, isSurfing, isCrouching, isMenuShowcase } = state;

    if (this.isThirdPerson) {
      this.thirdPersonRoot.position.copy(position);
      this.thirdPersonRoot.rotation.y = yaw + Math.PI;

      if (this.externalGLBLoaded) return;

      const crouchOffset = isCrouching ? -0.34 : 0;
      const runFactor = THREE.MathUtils.clamp(speed / 9.5, 0, 1.5);

      if (isMenuShowcase) {
        const breath = Math.sin(elapsedTime * 2.1);
        this.torsoPivot.position.y = 0.93 + breath * 0.008;
        this.torsoPivot.rotation.set(0.03, -0.18, 0);
        this.headPivot.rotation.set(-0.04 + breath * 0.015, 0.22 + Math.sin(elapsedTime * 0.7) * 0.08, 0);

        this.leftLegPivot.root.rotation.set(-0.08, 0, 0.04);
        this.leftLegPivot.knee.rotation.x = 0.14;
        this.rightLegPivot.root.rotation.set(0.12, 0, -0.04);
        this.rightLegPivot.knee.rotation.x = 0.08;

        this.leftArmPivot.root.rotation.set(0.08, 0, 0.14);
        this.leftArmPivot.elbow.rotation.x = -0.22;
        this.rightArmPivot.root.rotation.set(-0.18, 0, -0.14);
        this.rightArmPivot.elbow.rotation.x = -0.45;

        this.coatLeftTail.rotation.set(0.12 + Math.sin(elapsedTime * 2.4) * 0.05, 0, 0.08);
        this.coatRightTail.rotation.set(0.12 + Math.cos(elapsedTime * 2.4) * 0.05, 0, -0.08);
        this.coatBackTail.rotation.x = 0.18 + Math.sin(elapsedTime * 2.8) * 0.06;
        this.shortHairGroup.rotation.x = 0.04 + Math.sin(elapsedTime * 2.4) * 0.025;
        this.shortHairGroup.rotation.z = Math.cos(elapsedTime * 1.9) * 0.02;
      } else {
        if (grounded && runFactor > 0.05) {
          this.stridePhase += dt * (8.5 + runFactor * 5.2);
        }

        const swing = grounded ? Math.sin(this.stridePhase) * 0.78 * runFactor : 0.35;
        const oppSwing = grounded ? Math.sin(this.stridePhase + Math.PI) * 0.78 * runFactor : -0.28;

        this.leftLegPivot.root.rotation.x = swing;
        this.leftLegPivot.knee.rotation.x = Math.max(0, -swing * 0.95) + (grounded ? 0.08 : 0.55);

        this.rightLegPivot.root.rotation.x = oppSwing;
        this.rightLegPivot.knee.rotation.x = Math.max(0, -oppSwing * 0.95) + (grounded ? 0.08 : 0.42);

        this.leftArmPivot.root.rotation.set(oppSwing * 0.72, 0, 0.12);
        this.leftArmPivot.elbow.rotation.x = -0.35 - Math.max(0, -oppSwing) * 0.45;

        if (this.knifeState === 'slash') {
          this.knifeAnimTime += dt;
          const t = Math.min(1, this.knifeAnimTime / 0.34);
          const slashArc = Math.sin(t * Math.PI);
          this.rightArmPivot.root.rotation.set(-1.15 * slashArc, -0.65 * slashArc, -0.25);
          this.rightArmPivot.elbow.rotation.x = -0.65 - 0.55 * slashArc;
          if (t >= 1) this.knifeState = 'idle';
        } else {
          this.rightArmPivot.root.rotation.set(swing * 0.65 - 0.15, 0, -0.12);
          this.rightArmPivot.elbow.rotation.x = -0.52 - Math.max(0, -swing) * 0.4;
        }

        const bounce = grounded ? Math.abs(Math.sin(this.stridePhase)) * 0.038 * runFactor : 0;
        this.torsoPivot.position.y = 0.93 + crouchOffset + bounce;
        this.torsoPivot.rotation.x = runFactor * 0.16 + (isCrouching ? 0.24 : 0);
        this.torsoPivot.rotation.z = isSurfing ? roll * 1.15 : roll * 0.45;
        this.headPivot.rotation.x = -pitch * 0.65 - this.torsoPivot.rotation.x * 0.5;

        const flutter = Math.sin(elapsedTime * 11) * 0.06 * runFactor;
        const windBack = 0.14 + runFactor * 0.48 + (isSurfing ? 0.25 : 0);
        this.coatBackTail.rotation.x = windBack + flutter;
        this.coatLeftTail.rotation.set(windBack * 0.75 + flutter, 0, 0.12 + runFactor * 0.16);
        this.coatRightTail.rotation.set(windBack * 0.75 - flutter, 0, -0.12 - runFactor * 0.16);

        this.shortHairGroup.rotation.x = 0.05 + runFactor * 0.14 + Math.sin(elapsedTime * 12) * 0.025 * runFactor;
        this.shortHairGroup.rotation.z = roll * 0.35 + Math.cos(elapsedTime * 9) * 0.015;
      }
      return;
    }

    const targetSwayX = THREE.MathUtils.clamp(-lookDelta.x * 0.0012, -0.045, 0.045);
    const targetSwayY = THREE.MathUtils.clamp(lookDelta.y * 0.0012, -0.045, 0.045);
    this.swayOffset.x = THREE.MathUtils.lerp(this.swayOffset.x, targetSwayX, Math.min(1, dt * 14));
    this.swayOffset.y = THREE.MathUtils.lerp(this.swayOffset.y, targetSwayY, Math.min(1, dt * 14));

    if (grounded && speed > 0.4) {
      this.bobPhase += dt * (9.5 + speed * 0.45);
    } else {
      this.bobPhase += dt * 2.0;
    }

    const bobAmp = grounded ? Math.min(0.018, speed * 0.0014) : 0.003;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * bobAmp;

    this.viewmodelGroup.position.set(
      0.24 + this.swayOffset.x + bobX,
      -0.24 + this.swayOffset.y - bobY - (isCrouching ? 0.025 : 0),
      -0.44
    );
    this.viewmodelGroup.rotation.y = 0;
    this.viewmodelGroup.rotation.z = -roll * 0.85 - this.swayOffset.x * 1.4;
    this.viewmodelGroup.rotation.x = this.swayOffset.y * 1.2 + (isSurfing ? 0.08 : 0);

    this._updateKnifeAnimation(dt);
  }

  _updateKnifeAnimation(dt) {
    this.knifeAnimTime += dt;

    if (this.knifeState === 'slash') {
      const dur = 0.34;
      const t = Math.min(1, this.knifeAnimTime / dur);
      let swing = 0;
      let lift = 0;
      let lunge = 0;

      if (t < 0.22) {
        const w = t / 0.22;
        const easeW = 1 - Math.pow(1 - w, 2);
        swing = -0.32 * easeW;
        lift = 0.22 * easeW;
        lunge = -0.04 * easeW;
      } else if (t < 0.55) {
        const s = (t - 0.22) / 0.33;
        const easeS = 1 - Math.pow(1 - s, 3);
        swing = THREE.MathUtils.lerp(-0.32, 1.15, easeS);
        lift = THREE.MathUtils.lerp(0.22, -0.18, easeS);
        lunge = Math.sin(s * Math.PI) * 0.16;
      } else {
        const r = (t - 0.55) / 0.45;
        const easeR = 1 - Math.pow(1 - r, 2);
        swing = THREE.MathUtils.lerp(1.15, 0, easeR);
        lift = THREE.MathUtils.lerp(-0.18, 0, easeR);
        lunge = 0;
      }

      this.viewmodelGroup.position.x -= swing * 0.21;
      this.viewmodelGroup.position.y += lift * 0.16;
      this.viewmodelGroup.position.z -= lunge;
      this.viewmodelGroup.rotation.y += swing * 0.92;
      this.viewmodelGroup.rotation.x += lift * 0.65;
      this.viewmodelGroup.rotation.z += swing * 0.68;

      this.knifePivot.rotation.set(
        0.15 - swing * 0.55,
        -0.18 - swing * 0.85,
        -0.12 + swing * 1.15
      );
      this.biteHandle.rotation.y = THREE.MathUtils.lerp(this.biteHandle.rotation.y, 0, dt * 18);
      this.safeHandle.rotation.y = THREE.MathUtils.lerp(this.safeHandle.rotation.y, 0, dt * 18);

      if (t >= 1) this.knifeState = 'idle';
      return;
    }

    if (this.knifeState === 'draw') {
      const dur = 0.48;
      const t = Math.min(1, this.knifeAnimTime / dur);
      const ease = 1 - Math.pow(1 - t, 3);
      this.knifePivot.rotation.set(
        0.15 + Math.sin(t * Math.PI) * 1.8,
        -0.18 + (1 - ease) * Math.PI * 2,
        -0.12
      );
      this.biteHandle.rotation.y = Math.sin(t * Math.PI) * 2.6;
      this.safeHandle.rotation.y = -Math.sin(t * Math.PI) * 2.6;
      if (t >= 1) this.knifeState = 'idle';
      return;
    }

    if (this.knifeState === 'inspect_quick') {
      const dur = 0.55;
      const t = Math.min(1, this.knifeAnimTime / dur);
      this.knifePivot.rotation.set(
        0.15 + Math.sin(t * Math.PI * 2) * 0.85,
        -0.18 + t * Math.PI * 2,
        -0.12 + Math.sin(t * Math.PI) * 0.45
      );
      this.biteHandle.rotation.y = Math.sin(t * Math.PI * 2) * 2.4;
      this.safeHandle.rotation.y = -Math.sin(t * Math.PI * 2) * 2.4;
      if (t >= 1) {
        this.knifeState = this.inspectHoldActive ? 'inspect_loop' : 'idle';
        this.knifeAnimTime = 0;
      }
      return;
    }

    if (this.knifeState === 'inspect_loop') {
      const omega = 10.5;
      const phase = this.knifeAnimTime * omega;
      if (Math.floor((phase - dt * omega) / (Math.PI * 2)) !== Math.floor(phase / (Math.PI * 2))) {
        this.sound?.playKnifeSpin(1.05 + Math.random() * 0.15);
      }
      this.knifePivot.rotation.set(
        0.22 + Math.sin(phase) * 0.65,
        -0.18 + phase,
        -0.12 + Math.cos(phase) * 0.35
      );
      this.biteHandle.rotation.y = Math.sin(phase * 2) * 2.5;
      this.safeHandle.rotation.y = -Math.sin(phase * 2) * 2.5;
      return;
    }

    if (this.knifeState === 'flourish') {
      const dur = 0.85;
      const t = Math.min(1, this.knifeAnimTime / dur);
      this.knifePivot.rotation.set(
        0.15 + Math.sin(t * Math.PI * 3) * 1.4,
        -0.18 + t * Math.PI * 4,
        -0.12 + Math.sin(t * Math.PI * 2) * 0.7
      );
      this.biteHandle.rotation.y = Math.sin(t * Math.PI * 4) * 2.8;
      this.safeHandle.rotation.y = -Math.sin(t * Math.PI * 4) * 2.8;
      if (t >= 1) this.knifeState = 'idle';
      return;
    }

    this.knifePivot.rotation.x = THREE.MathUtils.lerp(this.knifePivot.rotation.x, 0.15, dt * 12);
    this.knifePivot.rotation.y = THREE.MathUtils.lerp(this.knifePivot.rotation.y, -0.18, dt * 12);
    this.knifePivot.rotation.z = THREE.MathUtils.lerp(this.knifePivot.rotation.z, -0.12, dt * 12);
    this.biteHandle.rotation.y = THREE.MathUtils.lerp(this.biteHandle.rotation.y, 0, dt * 14);
    this.safeHandle.rotation.y = THREE.MathUtils.lerp(this.safeHandle.rotation.y, 0, dt * 14);
  }

  onResize(width, height) {
    this.viewmodelCamera.aspect = width / height;
    this.viewmodelCamera.updateProjectionMatrix();
  }

  renderViewmodel() {
    if (this.isThirdPerson) return;
    this.renderer.clearDepth();
    this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
  }
}