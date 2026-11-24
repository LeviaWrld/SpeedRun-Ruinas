import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GoldenHourShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSpeedFactor: { value: 0 },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.6) },
    uSunVisible: { value: 1.0 },
    uGodRayIntensity: { value: 0.24 },
    uSepiaMix: { value: 0.34 },
    uVignette: { value: 0.38 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeedFactor;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform float uGodRayIntensity;
    uniform float uSepiaMix;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      vec2 centerOffset = uv - 0.5;
      float distCenter = length(centerOffset);

      // Micro-aberración cromática en los bordes cuando superas el 150% de velocidad en Surf/Bhop
      float ca = uSpeedFactor * 0.0045 * smoothstep(0.18, 0.72, distCenter);
      vec3 baseColor;
      baseColor.r = texture2D(tDiffuse, uv + centerOffset * ca).r;
      baseColor.g = texture2D(tDiffuse, uv).g;
      baseColor.b = texture2D(tDiffuse, uv - centerOffset * ca).b;

      // Rayos crepusculares volumétricos hacia el sol del ocaso
      if (uGodRayIntensity > 0.001 && uSunVisible > 0.01) {
        vec2 deltaTexCoord = (uv - uSunScreenPos) * (1.0 / 28.0) * 0.88;
        vec2 rayUv = uv;
        float illuminationDecay = 1.0;
        vec3 rays = vec3(0.0);

        for (int i = 0; i < 28; i++) {
          rayUv -= deltaTexCoord;
          vec3 sampleCol = texture2D(tDiffuse, clamp(rayUv, 0.001, 0.999)).rgb;
          float luma = dot(sampleCol, vec3(0.299, 0.587, 0.114));
          float brightMask = smoothstep(0.72, 1.35, luma);
          rays += sampleCol * brightMask * illuminationDecay * 0.055;
          illuminationDecay *= 0.94;
        }
        baseColor += rays * vec3(1.0, 0.68, 0.34) * uGodRayIntensity * uSunVisible;
      }

      // Gradación cinematográfica Tarde Sepia / Naranja
      float luminance = dot(baseColor, vec3(0.299, 0.587, 0.114));
      vec3 sepiaTone = vec3(
        dot(baseColor, vec3(0.393, 0.769, 0.189)),
        dot(baseColor, vec3(0.349, 0.686, 0.168)),
        dot(baseColor, vec3(0.272, 0.534, 0.131))
      );

      // Sombras sepia profundas + luces naranja dorado
      vec3 shadowTint = vec3(0.15, 0.07, 0.03);
      vec3 highlightTint = vec3(1.12, 0.84, 0.54);
      vec3 graded = mix(baseColor, sepiaTone * highlightTint, uSepiaMix);
      graded = mix(graded + shadowTint * (1.0 - smoothstep(0.0, 0.45, luminance)), graded, 0.65);

      // Viñeta cálida en bordes
      float vig = 1.0 - smoothstep(0.42, 0.95, distCenter) * uVignette;
      graded *= vig;

      gl_FragColor = vec4(graded, 1.0);
    }
  `
};

export function createGoldenHourVegetationMaterial(wheatTexture, sunDirection) {
  const mat = new THREE.MeshStandardMaterial({
    map: wheatTexture,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.02,
    color: new THREE.Color('#ffcf78')
  });

  mat.userData.uTime = { value: 0 };
  mat.userData.uWindStrength = { value: 1.0 };
  mat.userData.uPlayerPos = { value: new THREE.Vector3(0, -100, 0) };
  mat.userData.uSunDir = { value: sunDirection.clone().normalize() };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mat.userData.uTime;
    shader.uniforms.uWindStrength = mat.userData.uWindStrength;
    shader.uniforms.uPlayerPos = mat.userData.uPlayerPos;
    shader.uniforms.uSunDir = mat.userData.uSunDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform vec3 uPlayerPos;
        varying float vHeightFactor;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float h = clamp(uv.y, 0.0, 1.0);
        vHeightFactor = h;

        vec4 worldBase = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          worldBase = instanceMatrix * worldBase;
        #endif

        float wave1 = sin(uTime * 2.1 + worldBase.x * 0.24 + worldBase.z * 0.19);
        float wave2 = cos(uTime * 3.4 + worldBase.x * 0.55 - worldBase.z * 0.42) * 0.4;
        float sway = (wave1 + wave2) * 0.26 * h * h * uWindStrength;

        transformed.x += sway;
        transformed.z += sway * 0.65;

        // Reacción física al paso veloz de Irene
        vec3 toPlant = worldBase.xyz - uPlayerPos;
        float dPlayer = length(toPlant.xz);
        if (dPlayer < 2.4 && abs(toPlant.y) < 2.2) {
          float push = (1.0 - dPlayer / 2.4) * 0.75 * h;
          vec2 pushDir = normalize(toPlant.xz + vec2(0.001));
          transformed.x += pushDir.x * push;
          transformed.z += pushDir.y * push;
        }
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying float vHeightFactor;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        // Oclusión en la base del tallo + brillo dorado translúcido en las espigas superiores
        float ao = mix(0.52, 1.18, smoothstep(0.0, 0.85, vHeightFactor));
        gl_FragColor.rgb *= ao;
        gl_FragColor.rgb += vec3(0.14, 0.07, 0.01) * smoothstep(0.6, 1.0, vHeightFactor);
        #include <dithering_fragment>
        `
      );
  };

  return mat;
}

export class GoldenHourPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = 'high';

    this.sunPosition = new THREE.Vector3(-140, 52, -220);
    this.sunLight = null;
    this.hemiLight = null;
    this.sunMesh = null;
    this._projVec = new THREE.Vector3();

    this._setupLightingAndSun();
    this._setupComposer();
  }

  _setupLightingAndSun() {
    this.scene.fog = new THREE.FogExp2('#c97a38', 0.0036);

    this.hemiLight = new THREE.HemisphereLight('#ffd599', '#3d2514', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ff9e44', 3.1);
    this.sunLight.position.copy(this.sunPosition);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(4096, 4096);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 480;
    const d = 135;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Disco solar emissivo para disparar Bloom y rayos crepusculares
    const sunGeo = new THREE.SphereGeometry(14, 24, 24);
    const sunMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffdf9e'),
      fog: false
    });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.sunMesh.position.copy(this.sunPosition);
    this.scene.add(this.sunMesh);
  }

  _setupComposer() {
    const size = this.renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(this.renderer);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.x, size.y),
      0.42, // strength
      0.65, // radius
      0.82  // threshold
    );
    this.composer.addPass(this.bloomPass);

    this.goldenPass = new ShaderPass(GoldenHourShader);
    this.composer.addPass(this.goldenPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  setQuality(quality, textureBank = null) {
    this.quality = quality;
    if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(4096, 4096);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.42;
      this.goldenPass.uniforms.uGodRayIntensity.value = 0.24;
      this.goldenPass.uniforms.uSepiaMix.value = 0.34;
      if (textureBank) textureBank.setAnisotropy(16);
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.25;
      this.goldenPass.uniforms.uGodRayIntensity.value = 0.10;
      this.goldenPass.uniforms.uSepiaMix.value = 0.30;
      if (textureBank) textureBank.setAnisotropy(8);
    } else {
      this.renderer.setPixelRatio(1);
      this.sunLight.castShadow = false;
      this.bloomPass.enabled = false;
      this.goldenPass.uniforms.uGodRayIntensity.value = 0.0;
      this.goldenPass.uniforms.uSepiaMix.value = 0.24;
      if (textureBank) textureBank.setAnisotropy(2);
    }
    this.onResize(window.innerWidth, window.innerHeight);
  }

  triggerGoldenHourEasterEgg() {
    this.sunPosition.set(-145, 28, -225);
    this.sunLight.position.copy(this.sunPosition);
    this.sunMesh.position.copy(this.sunPosition);
    this.sunLight.color.set('#ff7b29');
    this.sunLight.intensity = 3.5;
    this.goldenPass.uniforms.uGodRayIntensity.value = 0.38;
    this.goldenPass.uniforms.uSepiaMix.value = 0.44;
  }

  onResize(width, height) {
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  update(elapsedTime, playerPos, excessSpeedRatio = 0) {
    this.goldenPass.uniforms.uTime.value = elapsedTime;
    this.goldenPass.uniforms.uSpeedFactor.value = THREE.MathUtils.clamp(excessSpeedRatio, 0, 1);

    // Mantener la cámara de sombras centrada alrededor de Irene
    if (playerPos) {
      this.sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
      this.sunLight.position.set(
        playerPos.x + this.sunPosition.x,
        this.sunPosition.y,
        playerPos.z + this.sunPosition.z
      );
      this.sunMesh.position.copy(this.sunLight.position);
    }

    // Proyectar posición del sol a coordenadas de pantalla (0..1)
    this._projVec.copy(this.sunMesh.position).project(this.camera);
    const sx = this._projVec.x * 0.5 + 0.5;
    const sy = this._projVec.y * 0.5 + 0.5;
    this.goldenPass.uniforms.uSunScreenPos.value.set(sx, sy);

    const facingSun = this._projVec.z < 1.0 ? 1.0 : 0.0;
    const edgeFade = 1.0 - THREE.MathUtils.smoothstep(Math.hypot(sx - 0.5, sy - 0.5), 0.35, 0.95);
    this.goldenPass.uniforms.uSunVisible.value = facingSun * edgeFade;
  }

  render() {
    this.composer.render();
  }
}