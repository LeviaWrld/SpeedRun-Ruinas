import * as THREE from 'three';

function hash2D(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uz = fz * fz * (3.0 - 2.0 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 4) {
  let value = 0.0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

function ridgedNoise(x, z, octaves = 4) {
  let value = 0.0;
  let amp = 0.55;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    const n = 1.0 - Math.abs(valueNoise2D(x * freq, z * freq) * 2.0 - 1.0);
    value += amp * n * n;
    freq *= 2.12;
    amp *= 0.48;
  }
  return value;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class HorizonScenery {
  constructor(scene, sunDirection = new THREE.Vector3(0.4, 0.25, -0.85)) {
    this.scene = scene;
    this.sunDir = sunDirection.clone().normalize();

    // Centro alineado con el plano de pradera (0, groundY, -130)
    this.centerZ = -130;

    this.group = new THREE.Group();
    this.group.name = 'HorizonScenery';
    this.group.position.set(0, -3.5, this.centerZ);
    this.scene.add(this.group);

    this.mountainMat = null;
    this.riverMat = null;
    this.disposables = [];

    this._buildMountainRing();
    this._buildGoldenRiver();
    this._buildFoothillTrees();
  }

  /**
   * Altura procedural del terreno en coordenadas locales respecto a (0, groundY, centerZ).
   * Mantiene el centro jugable libre y oculta el borde cuadrado de la pradera (270 m).
   */
  _getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);

    // Borde interno enterrado bajo la pradera para evitar z-fighting
    if (r < 200) return -2.2;

    // Colinas suaves que ya superan el nivel del suelo antes de los 270 m
    const foothillMask = smoothstep(200, 310, r);
    const foothillNoise = fbm(x * 0.0045 + 11.3, z * 0.0045 - 7.1, 4);
    const foothills = foothillMask * (8.0 + foothillNoise * 36.0);

    // Cordillera principal a media y larga distancia
    const mountainMask = smoothstep(320, 760, r);
    const ridges = ridgedNoise(x * 0.0024 - 4.2, z * 0.0024 + 9.5, 4);
    const macro = fbm(x * 0.0012 + 2.1, z * 0.0012 - 3.4, 3);

    // Enfatizar picos más dramáticos hacia el horizonte frontal (-Z)
    const frontEmphasis = 0.82 + 0.38 * smoothstep(0.2, -0.85, z / Math.max(r, 1.0));
    const peaks = mountainMask * (35.0 + ridges * 165.0 + macro * 55.0) * frontEmphasis;

    // Transición suave de descenso en el borde exterior extremo (1250 m)
    const outerTaper = 1.0 - smoothstep(1080, 1280, r) * 0.35;

    const baseLift = -2.2 * (1.0 - smoothstep(198, 222, r));
    return baseLift + (foothills + peaks) * outerTaper;
  }

  _buildMountainRing() {
    const radialSegs = 168;
    const ringSegs = 54;
    const innerR = 196;
    const outerR = 1280;

    const vertCount = (radialSegs + 1) * (ringSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices = [];

    const cMeadow = new THREE.Color('#6f743c');
    const cDryGrass = new THREE.Color('#9e7c44');
    const cRockWarm = new THREE.Color('#7d5a48');
    const cPeakSlate = new THREE.Color('#5a4f5c');
    const cSunCrest = new THREE.Color('#b88964');
    const tmpColor = new THREE.Color();

    let ptr = 0;
    for (let j = 0; j <= ringSegs; j++) {
      const t = j / ringSegs;
      // Más densidad en colinas cercanas y pasos más largos hacia el horizonte
      const r = innerR + (outerR - innerR) * Math.pow(t, 1.55);

      for (let i = 0; i <= radialSegs; i++) {
        const theta = (i / radialSegs) * Math.PI * 2;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        const y = this._getTerrainHeight(x, z);

        positions[ptr * 3] = x;
        positions[ptr * 3 + 1] = y;
        positions[ptr * 3 + 2] = z;

        // Coloración por altitud y variación orgánica
        const nVar = fbm(x * 0.008, z * 0.008, 2);
        if (y < 26) {
          tmpColor.copy(cMeadow).lerp(cDryGrass, smoothstep(4, 26, y) * 0.85 + nVar * 0.15);
        } else if (y < 88) {
          tmpColor.copy(cDryGrass).lerp(cRockWarm, smoothstep(26, 88, y));
        } else {
          tmpColor.copy(cRockWarm).lerp(cPeakSlate, smoothstep(88, 175, y));
          if (y > 145) {
            tmpColor.lerp(cSunCrest, smoothstep(145, 215, y) * 0.45);
          }
        }

        colors[ptr * 3] = tmpColor.r;
        colors[ptr * 3 + 1] = tmpColor.g;
        colors[ptr * 3 + 2] = tmpColor.b;
        ptr++;
      }
    }

    const row = radialSegs + 1;
    for (let j = 0; j < ringSegs; j++) {
      for (let i = 0; i < radialSegs; i++) {
        const a = j * row + i;
        const b = a + 1;
        const c = (j + 1) * row + i;
        const d = c + 1;

        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.mountainMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: this.sunDir.clone() },
        uSunColor: { value: new THREE.Color('#ffbe73') },
        uSkyAmbient: { value: new THREE.Color('#6b5e7a') },
        uHazeColor: { value: new THREE.Color('#e4a36a') },
        uSunGlowColor: { value: new THREE.Color('#ffd38c') }
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        varying vec3 vColor;
        varying vec3 vNormal;
        varying vec3 vWorldPos;

        void main() {
          vColor = aColor;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyAmbient;
        uniform vec3 uHazeColor;
        uniform vec3 uSunGlowColor;

        varying vec3 vColor;
        varying vec3 vNormal;
        varying vec3 vWorldPos;

        void main() {
          vec3 N = normalize(vNormal);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Luz solar cálida con wrap suave para relieve de atardecer
          float ndl = max(dot(N, L), 0.0);
          float wrap = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
          float hemi = N.y * 0.5 + 0.5;

          vec3 ambient = mix(uSkyAmbient * 0.55, uSunColor * 0.42, hemi * 0.65);
          vec3 lit = vColor * (ambient + uSunColor * (ndl * 0.85 + wrap * 0.28));

          // Perspectiva aérea dorada según distancia
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(max(dist - 190.0, 0.0) * 0.00145, 1.45));
          fogFactor = clamp(fogFactor, 0.0, 0.90);

          float sunAlign = pow(max(dot(-V, L), 0.0), 4.0);
          vec3 haze = mix(uHazeColor, uSunGlowColor, sunAlign * 0.62);

          vec3 finalColor = mix(lit, haze, fogFactor);
          gl_FragColor = vec4(finalColor, 1.0);

          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });

    const mesh = new THREE.Mesh(geo, this.mountainMat);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.disposables.push(geo, this.mountainMat);
  }

  _buildGoldenRiver() {
    // Cinta serpenteante sobre el valle lejano (fuera del corredor jugable)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-250, 0.24, -140),
      new THREE.Vector3(-125, 0.24, -172),
      new THREE.Vector3(10, 0.24, -155),
      new THREE.Vector3(128, 0.24, -112),
      new THREE.Vector3(175, 0.24, -15),
      new THREE.Vector3(160, 0.24, 110),
      new THREE.Vector3(215, 0.24, 210)
    ]);

    const lengthSegs = 120;
    const halfWidth = 14.5;
    const positions = [];
    const uvs = [];
    const indices = [];

    const up = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3();

    for (let i = 0; i <= lengthSegs; i++) {
      const u = i / lengthSegs;
      const pt = curve.getPoint(u);
      const tangent = curve.getTangent(u).normalize();
      side.crossVectors(tangent, up).normalize();

      // Variación orgánica del ancho del cauce
      const w = halfWidth * (0.85 + 0.3 * Math.sin(u * Math.PI * 5.0));

      const left = pt.clone().addScaledVector(side, -w);
      const right = pt.clone().addScaledVector(side, w);

      positions.push(left.x, left.y, left.z);
      positions.push(right.x, right.y, right.z);

      uvs.push(0, u * 18.0);
      uvs.push(1, u * 18.0);

      if (i < lengthSegs) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.riverMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDir.clone() },
        uWaterDeep: { value: new THREE.Color('#2c4248') },
        uWaterShallow: { value: new THREE.Color('#5c6348') },
        uSunColor: { value: new THREE.Color('#ffd382') },
        uHazeColor: { value: new THREE.Color('#e4a36a') }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterShallow;
        uniform vec3 uSunColor;
        uniform vec3 uHazeColor;

        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          // Ondulaciones procedurales del cauce
          float w1 = sin(vWorldPos.x * 0.22 + vWorldPos.z * 0.16 + uTime * 1.4);
          float w2 = cos(vWorldPos.x * 0.37 - vWorldPos.z * 0.29 - uTime * 1.9);
          float w3 = sin((vWorldPos.x + vWorldPos.z) * 0.65 + uTime * 2.6);

          vec3 N = normalize(vec3((w1 + w2 * 0.6) * 0.045, 1.0, (w2 - w3 * 0.5) * 0.045));

          // Fresnel + reflejo solar dorado
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          vec3 R = reflect(-L, N);
          float spec = pow(max(dot(R, V), 0.0), 72.0) * 1.65;
          float broadGlint = pow(max(dot(R, V), 0.0), 14.0) * 0.35;

          float centerFactor = sin(vUv.x * 3.14159265);
          vec3 baseWater = mix(uWaterShallow, uWaterDeep, centerFactor);
          vec3 skyReflect = mix(uHazeColor, uSunColor, 0.55);

          vec3 col = mix(baseWater, skyReflect, clamp(fresnel * 0.85 + 0.18, 0.0, 0.92));
          col += uSunColor * (spec + broadGlint);

          // Neblina de distancia
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = clamp((dist - 180.0) / 550.0, 0.0, 0.78);
          col = mix(col, uHazeColor, fogFactor);

          // Orillas suavizadas para integrarse sin cortes sobre la pradera
          float bankAlpha = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
          float endsAlpha = smoothstep(0.0, 1.5, vUv.y) * smoothstep(18.0, 16.5, vUv.y);
          float alpha = bankAlpha * endsAlpha * 0.92;

          gl_FragColor = vec4(col, alpha);

          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });

    const riverMesh = new THREE.Mesh(geo, this.riverMat);
    riverMesh.renderOrder = 1;
    this.group.add(riverMesh);
    this.disposables.push(geo, this.riverMat);
  }

  _buildFoothillTrees() {
    // Cipreses/pinos distantes en las laderas bajas (1 solo draw call)
    const count = 320;
    const coneGeo = new THREE.ConeGeometry(1.8, 9.5, 6);
    coneGeo.translate(0, 4.75, 0);

    const treeMat = new THREE.MeshStandardMaterial({
      color: '#3c492d',
      roughness: 0.95,
      metalness: 0.0
    });

    const instanced = new THREE.InstancedMesh(coneGeo, treeMat, count);
    const dummy = new THREE.Object3D();

    let placed = 0;
    let seed = 1;
    while (placed < count && seed < 2000) {
      const a = hash2D(seed, 13.7) * Math.PI * 2;
      const r = 225 + hash2D(seed, 91.3) * 195;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = this._getTerrainHeight(x, z);
      seed++;

      if (y < 2.0 || y > 48.0) continue;

      dummy.position.set(x, y - 0.5, z);
      const s = 0.8 + hash2D(seed, 47.1) * 1.1;
      dummy.scale.set(s * 0.85, s * (0.95 + hash2D(seed, 5.2) * 0.55), s * 0.85);
      dummy.rotation.y = hash2D(seed, 71.9) * Math.PI * 2;
      dummy.updateMatrix();
      instanced.setMatrixAt(placed, dummy.matrix);
      placed++;
    }

    instanced.count = placed;
    instanced.instanceMatrix.needsUpdate = true;
    this.group.add(instanced);
    this.disposables.push(coneGeo, treeMat);
  }

  setLevel(levelId) {
    // Nivel 3 tiene el fondo del cañón a y = -26; Niveles 1 y 2 a y = -3.5
    const groundY = levelId === 3 ? -26 : -3.5;
    this.group.position.set(0, groundY, this.centerZ);
  }

  setSunDirection(sunDirection) {
    if (!sunDirection) return;
    this.sunDir.copy(sunDirection).normalize();
    if (this.mountainMat) {
      this.mountainMat.uniforms.uSunDir.value.copy(this.sunDir);
    }
    if (this.riverMat) {
      this.riverMat.uniforms.uSunDir.value.copy(this.sunDir);
    }
  }

  update(dt, elapsedTime) {
    if (this.riverMat) {
      this.riverMat.uniforms.uTime.value = elapsedTime;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.disposables.length = 0;
  }
}