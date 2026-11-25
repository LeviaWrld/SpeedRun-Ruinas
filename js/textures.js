import * as THREE from 'three';

const TEXTURE_MANIFEST = [
  { key: 'grass', base: 'grass_meadow', repeat: [150, 150], srgb: true, fallback: '#4e6b32' },
  { key: 'wheat', base: 'wheat_field', repeat: [1, 1], srgb: true, alphaStalks: true, fallback: '#d49b35' },
  { key: 'concrete', base: 'weathered_concrete', repeat: [1, 1], srgb: true, fallback: '#8c8881' },
  { key: 'metal', base: 'rusted_metal', repeat: [1, 1], srgb: true, fallback: '#5e493a' },
  { key: 'coat', base: 'irene_coat_fabric', repeat: [2, 2], srgb: true, fallback: '#36332e' },
  { key: 'pants', base: 'cream_pants', repeat: [2, 2], srgb: true, fallback: '#d6c7ae' },
  { key: 'gloves', base: 'gloves_tactical', repeat: [2, 2], srgb: true, fallback: '#222224' },
  { key: 'knife', base: 'knife_steel', repeat: [1, 1], srgb: true, fallback: '#aeb6bf' },
  { key: 'skybox', base: 'skybox_golden_hour', repeat: [1, 1], srgb: true, sky: true, fallback: '#e88d2a' },
  { key: 'hair', base: 'irene_hair_blonde', repeat: [1, 1], srgb: true, fallback: '#dbb468' },
  { key: 'skin', base: 'irene_skin', repeat: [1, 1], srgb: true, fallback: '#e2b293' }
];

function createDetailedFallbackTexture(hexColor, isSky = false) {
  const canvas = document.createElement('canvas');
  canvas.width = isSky ? 256 : 128;
  canvas.height = isSky ? 128 : 128;
  const ctx = canvas.getContext('2d');

  if (isSky) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#4f2f1e');
    grad.addColorStop(0.52, '#e88d2a');
    grad.addColorStop(0.74, '#ffd180');
    grad.addColorStop(1, '#3b2112');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Ruido granular de respaldo para evitar aspecto plástico plano
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (isSky) {
    tex.mapping = THREE.EquirectangularReflectionMapping;
  }
  return tex;
}

function createWheatAlphaCutoutTexture(image) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;

  // Recortar siluetas de múltiples tallos y espigas para que no parezcan tarjetas rectangulares
  for (let y = 0; y < size; y++) {
    const v = 1.0 - y / size; // 0 en la base, 1 en la punta superior
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      // Generar 9 tallos ondulados por textura
      const stalkWave = Math.abs(Math.sin((u * 9.0 + Math.sin(v * 4.5) * 0.14) * Math.PI));
      const thickness = (1.0 - v * 0.68) * 0.58;
      const earBulge = v > 0.55 && v < 0.94 ? Math.sin(((v - 0.55) / 0.39) * Math.PI) * 0.24 : 0;

      const insideStalk = stalkWave < thickness + earBulge;
      data[idx + 3] = insideStalk ? 255 : 0;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function generatePBRMapsFromImage(image, strength = 2.8) {
  try {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, size, size);

    const src = ctx.getImageData(0, 0, size, size).data;
    const normImg = ctx.createImageData(size, size);
    const roughImg = ctx.createImageData(size, size);
    const nDst = normImg.data;
    const rDst = roughImg.data;

    const lum = (x, y) => {
      const wx = (x + size) % size;
      const wy = (y + size) % size;
      const idx = (wy * size + wx) * 4;
      return (src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114) / 255;
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const tl = lum(x - 1, y - 1);
        const t = lum(x, y - 1);
        const tr = lum(x + 1, y - 1);
        const l = lum(x - 1, y);
        const c = lum(x, y);
        const r = lum(x + 1, y);
        const bl = lum(x - 1, y + 1);
        const b = lum(x, y + 1);
        const br = lum(x + 1, y + 1);

        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dZ = 1.0;

        const invLen = 1.0 / Math.hypot(dX, dY, dZ);
        const idx = (y * size + x) * 4;

        nDst[idx] = ((-dX * invLen) * 0.5 + 0.5) * 255;
        nDst[idx + 1] = ((-dY * invLen) * 0.5 + 0.5) * 255;
        nDst[idx + 2] = ((dZ * invLen) * 0.5 + 0.5) * 255;
        nDst[idx + 3] = 255;

        // Las grietas oscuras tienen mayor rugosidad; las zonas pulidas reflejan más luz
        const roughVal = Math.min(255, Math.max(40, Math.round((1.0 - c * 0.55) * 235)));
        rDst[idx] = roughVal;
        rDst[idx + 1] = roughVal;
        rDst[idx + 2] = roughVal;
        rDst[idx + 3] = 255;
      }
    }

    ctx.putImageData(normImg, 0, 0);
    const normalTex = new THREE.CanvasTexture(canvas);
    normalTex.wrapS = THREE.RepeatWrapping;
    normalTex.wrapT = THREE.RepeatWrapping;

    const rCanvas = document.createElement('canvas');
    rCanvas.width = size;
    rCanvas.height = size;
    rCanvas.getContext('2d').putImageData(roughImg, 0, 0);
    const roughTex = new THREE.CanvasTexture(rCanvas);
    roughTex.wrapS = THREE.RepeatWrapping;
    roughTex.wrapT = THREE.RepeatWrapping;

    return { normalTex, roughTex };
  } catch {
    return { normalTex: null, roughTex: null };
  }
}

function loadImageWithFlexibleExtension(baseName) {
  const candidates = [
    `./assets/textures/${baseName}.jpg`,
    `./assets/textures/${baseName}.jpeg`,
    `./assets/textures/${baseName}.png`,
    `./assets/textures/${baseName}.webp`,
    `./assets/textures/${baseName}.jpg.jpeg`,
    `./assets/textures/${baseName}.jpg.png`,
    `./assets/textures/${baseName}.jpg.webp`
  ];

  return new Promise((resolve) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= candidates.length) {
        resolve(null);
        return;
      }
      const url = candidates[idx++];
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve({ img, url });
      img.onerror = () => tryNext();
      img.src = url;
    };
    tryNext();
  });
}

export class TextureBank {
  constructor(renderer) {
    this.maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    this.textures = {};
    this.normals = {};
    this.roughnessMaps = {};
    this.materials = {};
    this.loadReport = { loaded: [], fallback: [] };
  }

  async loadAll(onProgress = () => {}) {
    let completed = 0;
    const total = TEXTURE_MANIFEST.length;

    const tasks = TEXTURE_MANIFEST.map(async (item) => {
      const found = await loadImageWithFlexibleExtension(item.base);

      if (found) {
        this.loadReport.loaded.push(found.url.replace('./assets/textures/', ''));
        let tex;

        if (item.alphaStalks) {
          tex = createWheatAlphaCutoutTexture(found.img);
        } else {
          tex = new THREE.Texture(found.img);
          tex.needsUpdate = true;
        }

        if (item.srgb) tex.colorSpace = THREE.SRGBColorSpace;

        if (item.sky) {
          tex.mapping = THREE.EquirectangularReflectionMapping;
        } else {
          tex.wrapS = THREE.RepeatWrapping;
          if (!item.alphaStalks) tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(item.repeat[0], item.repeat[1]);
          tex.anisotropy = this.maxAnisotropy;
        }

        this.textures[item.key] = tex;

        if (!item.sky && !item.alphaStalks && item.key !== 'skin') {
          const strength = item.key === 'concrete' || item.key === 'metal' ? 3.2 : 1.7;
          const { normalTex, roughTex } = generatePBRMapsFromImage(found.img, strength);
          if (normalTex) {
            normalTex.repeat.set(item.repeat[0], item.repeat[1]);
            normalTex.anisotropy = this.maxAnisotropy;
            this.normals[item.key] = normalTex;
          }
          if (roughTex) {
            roughTex.repeat.set(item.repeat[0], item.repeat[1]);
            roughTex.anisotropy = this.maxAnisotropy;
            this.roughnessMaps[item.key] = roughTex;
          }
        }
      } else {
        this.loadReport.fallback.push(`${item.base}.jpg`);
        this.textures[item.key] = createDetailedFallbackTexture(item.fallback, Boolean(item.sky));
      }

      completed++;
      onProgress(
        Math.round((completed / total) * 100),
        found ? `Textura aplicada: ${item.base}` : `Buscando ${item.base}...`
      );
    });

    await Promise.all(tasks);
    this._buildSharedMaterials();
    return this;
  }

  _buildSharedMaterials() {
    this.materials.grass = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      normalMap: this.normals.grass || null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.roughnessMaps.grass || null,
      roughness: 0.92,
      metalness: 0.02
    });

    this.materials.concrete = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      normalMap: this.normals.concrete || null,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: this.roughnessMaps.concrete || null,
      roughness: 0.86,
      metalness: 0.06
    });

    this.materials.surfConcrete = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      normalMap: this.normals.concrete || null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: this.roughnessMaps.concrete || null,
      color: new THREE.Color('#f0e5d5'),
      roughness: 0.58,
      metalness: 0.16
    });

    this.materials.metal = new THREE.MeshStandardMaterial({
      map: this.textures.metal,
      normalMap: this.normals.metal || null,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: this.roughnessMaps.metal || null,
      roughness: 0.54,
      metalness: 0.78
    });

    this.materials.coat = new THREE.MeshStandardMaterial({
      map: this.textures.coat,
      normalMap: this.normals.coat || null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.roughnessMaps.coat || null,
      roughness: 0.78,
      metalness: 0.14
    });

    this.materials.pants = new THREE.MeshStandardMaterial({
      map: this.textures.pants,
      normalMap: this.normals.pants || null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.roughnessMaps.pants || null,
      roughness: 0.88,
      metalness: 0.04
    });

    this.materials.gloves = new THREE.MeshStandardMaterial({
      map: this.textures.gloves,
      normalMap: this.normals.gloves || null,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: this.roughnessMaps.gloves || null,
      roughness: 0.62,
      metalness: 0.22
    });

    this.materials.knife = new THREE.MeshStandardMaterial({
      map: this.textures.knife,
      normalMap: this.normals.knife || null,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: this.roughnessMaps.knife || null,
      roughness: 0.20,
      metalness: 0.95
    });

    this.materials.hair = new THREE.MeshStandardMaterial({
      map: this.textures.hair,
      normalMap: this.normals.hair || null,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.48,
      metalness: 0.10
    });

    this.materials.skin = new THREE.MeshStandardMaterial({
      map: this.textures.skin,
      roughness: 0.62,
      metalness: 0.02
    });
  }

  setAnisotropy(level) {
    Object.values(this.textures).forEach((tex) => {
      if (tex && !tex.mapping) {
        tex.anisotropy = level;
        tex.needsUpdate = true;
      }
    });
  }
}