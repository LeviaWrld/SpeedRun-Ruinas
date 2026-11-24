import * as THREE from 'three';

const TEXTURE_MANIFEST = [
  { key: 'grass', file: 'grass_meadow.jpg', repeat: [18, 18], srgb: true, fallback: '#4e6b32' },
  { key: 'wheat', file: 'wheat_field.jpg', repeat: [1, 1], srgb: true, fallback: '#d49b35' },
  { key: 'concrete', file: 'weathered_concrete.jpg', repeat: [4, 4], srgb: true, fallback: '#8c8881' },
  { key: 'metal', file: 'rusted_metal.jpg', repeat: [3, 3], srgb: true, fallback: '#5e493a' },
  { key: 'coat', file: 'irene_coat_fabric.jpg', repeat: [2, 2], srgb: true, fallback: '#36332e' },
  { key: 'pants', file: 'cream_pants.jpg', repeat: [2, 2], srgb: true, fallback: '#d6c7ae' },
  { key: 'gloves', file: 'gloves_tactical.jpg', repeat: [2, 2], srgb: true, fallback: '#222224' },
  { key: 'knife', file: 'knife_steel.jpg', repeat: [1, 1], srgb: true, fallback: '#aeb6bf' },
  { key: 'skybox', file: 'skybox_golden_hour.jpg', repeat: [1, 1], srgb: true, sky: true, fallback: '#e88d2a' },
  { key: 'hair', file: 'irene_hair_blonde.jpg', repeat: [1, 1], srgb: true, fallback: '#dbb468' },
  { key: 'skin', file: 'irene_skin.jpg', repeat: [1, 1], srgb: true, fallback: '#e2b293' }
];

function createFallbackTexture(hexColor, isSky = false) {
  const canvas = document.createElement('canvas');
  canvas.width = isSky ? 64 : 16;
  canvas.height = isSky ? 32 : 16;
  const ctx = canvas.getContext('2d');

  if (isSky) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#5a3928');
    grad.addColorStop(0.55, '#e88d2a');
    grad.addColorStop(0.75, '#ffd180');
    grad.addColorStop(1, '#3b2112');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = hexColor;
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (isSky) {
    tex.mapping = THREE.EquirectangularReflectionMapping;
  }
  return tex;
}

function generateNormalMapFromImage(image, strength = 2.2) {
  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, size, size);

    const src = ctx.getImageData(0, 0, size, size).data;
    const dstImg = ctx.createImageData(size, size);
    const dst = dstImg.data;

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
        const r = lum(x + 1, y);
        const bl = lum(x - 1, y + 1);
        const b = lum(x, y + 1);
        const br = lum(x + 1, y + 1);

        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dZ = 1.0;

        const invLen = 1.0 / Math.hypot(dX, dY, dZ);
        const idx = (y * size + x) * 4;
        dst[idx] = ((-dX * invLen) * 0.5 + 0.5) * 255;
        dst[idx + 1] = ((-dY * invLen) * 0.5 + 0.5) * 255;
        dst[idx + 2] = ((dZ * invLen) * 0.5 + 0.5) * 255;
        dst[idx + 3] = 255;
      }
    }

    ctx.putImageData(dstImg, 0, 0);
    const normalTex = new THREE.CanvasTexture(canvas);
    normalTex.wrapS = THREE.RepeatWrapping;
    normalTex.wrapT = THREE.RepeatWrapping;
    return normalTex;
  } catch {
    return null;
  }
}

export class TextureBank {
  constructor(renderer) {
    this.maxAnisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    this.textures = {};
    this.normals = {};
    this.materials = {};
  }

  async loadAll(onProgress = () => {}) {
    const loader = new THREE.TextureLoader();
    let loaded = 0;
    const total = TEXTURE_MANIFEST.length;

    const tasks = TEXTURE_MANIFEST.map((item) => {
      return new Promise((resolve) => {
        const url = `./assets/textures/${item.file}`;
        loader.load(
          url,
          (tex) => {
            if (item.srgb) tex.colorSpace = THREE.SRGBColorSpace;
            if (item.sky) {
              tex.mapping = THREE.EquirectangularReflectionMapping;
            } else {
              tex.wrapS = THREE.RepeatWrapping;
              tex.wrapT = THREE.RepeatWrapping;
              tex.repeat.set(item.repeat[0], item.repeat[1]);
              tex.anisotropy = this.maxAnisotropy;
            }
            this.textures[item.key] = tex;

            if (!item.sky && item.key !== 'skin' && item.key !== 'wheat' && tex.image) {
              const norm = generateNormalMapFromImage(
                tex.image,
                item.key === 'concrete' || item.key === 'metal' ? 2.6 : 1.4
              );
              if (norm) {
                norm.repeat.set(item.repeat[0], item.repeat[1]);
                norm.anisotropy = this.maxAnisotropy;
                this.normals[item.key] = norm;
              }
            }

            loaded++;
            onProgress(Math.round((loaded / total) * 100), `Textura cargada: ${item.file}`);
            resolve();
          },
          undefined,
          () => {
            this.textures[item.key] = createFallbackTexture(item.fallback, Boolean(item.sky));
            loaded++;
            onProgress(Math.round((loaded / total) * 100), `Respaldo activo: ${item.file}`);
            resolve();
          }
        );
      });
    });

    await Promise.all(tasks);
    this._buildSharedMaterials();
    return this;
  }

  _buildSharedMaterials() {
    this.materials.grass = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      normalMap: this.normals.grass || null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.92,
      metalness: 0.02
    });

    this.materials.concrete = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      normalMap: this.normals.concrete || null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.84,
      metalness: 0.06
    });

    this.materials.surfConcrete = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      normalMap: this.normals.concrete || null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: new THREE.Color('#e8dfd1'),
      roughness: 0.62,
      metalness: 0.14
    });

    this.materials.metal = new THREE.MeshStandardMaterial({
      map: this.textures.metal,
      normalMap: this.normals.metal || null,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.58,
      metalness: 0.72
    });

    this.materials.coat = new THREE.MeshStandardMaterial({
      map: this.textures.coat,
      normalMap: this.normals.coat || null,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.76,
      metalness: 0.12
    });

    this.materials.pants = new THREE.MeshStandardMaterial({
      map: this.textures.pants,
      normalMap: this.normals.pants || null,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.86,
      metalness: 0.04
    });

    this.materials.gloves = new THREE.MeshStandardMaterial({
      map: this.textures.gloves,
      normalMap: this.normals.gloves || null,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.65,
      metalness: 0.18
    });

    this.materials.knife = new THREE.MeshStandardMaterial({
      map: this.textures.knife,
      normalMap: this.normals.knife || null,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.22,
      metalness: 0.94
    });

    this.materials.hair = new THREE.MeshStandardMaterial({
      map: this.textures.hair,
      normalMap: this.normals.hair || null,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.52,
      metalness: 0.08
    });

    this.materials.skin = new THREE.MeshStandardMaterial({
      map: this.textures.skin,
      roughness: 0.64,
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