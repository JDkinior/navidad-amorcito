import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { GiftItem } from '../data/gifts';
import { useGiftStore } from '../store/useGiftStore';
import { getGiftTagTexture, getGlowSpriteTexture, getPaperTextures } from '../utils/textures';
import { holidayAudio } from '../utils/audio';
import { assetUrl, DRACO_PATH } from '../utils/assets';

interface InteractiveGiftStageProps {
  gift: GiftItem;
}

interface ScrapParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const SPARK_COUNT = 130;
const SOUND_RING_POOL = 4;
const MASK_SIZE = 512;

export function InteractiveGiftStage({ gift }: InteractiveGiftStageProps) {
  const baseGltf = useGLTF(assetUrl('models/gift_box_base.glb'), DRACO_PATH);
  const lidGltf = useGLTF(assetUrl('models/gift_box_lid.glb'), DRACO_PATH);
  const bowGltf = useGLTF(assetUrl('models/gift_bow.glb'), DRACO_PATH);
  const tagGltf = useGLTF(assetUrl('models/gift_tag.glb'), DRACO_PATH);
  const itemGltf = useGLTF(gift.modelPath, DRACO_PATH);

  const stage = useGiftStore((s) => s.stage);
  const shakeProgress = useGiftStore((s) => s.shakeProgress);
  const shakePulse = useGiftStore((s) => s.shakePulse);
  const ribbonUntied = useGiftStore((s) => s.ribbonUntied);
  const paperCleared = useGiftStore((s) => s.paperCleared);
  const lidOpened = useGiftStore((s) => s.lidOpened);
  const setStage = useGiftStore((s) => s.setStage);
  const addShakeEnergy = useGiftStore((s) => s.addShakeEnergy);
  const untieRibbon = useGiftStore((s) => s.untieRibbon);
  const setTearRatio = useGiftStore((s) => s.setTearRatio);
  const clearPaper = useGiftStore((s) => s.clearPaper);
  const openLid = useGiftStore((s) => s.openLid);

  const { gl, camera } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const boxWrapRef = useRef<THREE.Group>(null);
  const lidPivotRef = useRef<THREE.Group>(null);
  const ribbonGroupRef = useRef<THREE.Group>(null);
  const tagRef = useRef<THREE.Group>(null);
  const itemRevealRef = useRef<THREE.Group>(null);
  const paperMeshRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const scrapsGroupRef = useRef<THREE.Group>(null);
  const sparksRef = useRef<THREE.Points>(null);

  const ringMeshesRef = useRef<Array<THREE.Mesh | null>>([]);
  const ringStateRef = useRef(
    Array.from({ length: SOUND_RING_POOL }, () => ({ active: false, age: 0 })),
  );
  const ringCursorRef = useRef(0);
  const spawnSoundRing = () => {
    const idx = ringCursorRef.current % SOUND_RING_POOL;
    ringCursorRef.current += 1;
    ringStateRef.current[idx].active = true;
    ringStateRef.current[idx].age = 0;
    const m = ringMeshesRef.current[idx];
    if (m) {
      m.visible = true;
      m.scale.setScalar(0.75);
    }
  };
  const scrapsRef = useRef<ScrapParticle[]>([]);
  const sparkVelRef = useRef<Float32Array>(new Float32Array(SPARK_COUNT * 3));
  const sparkActiveRef = useRef(false);
  const sparkAgeRef = useRef(0);

  // Physical grab-and-shake spring state
  const grabTarget = useRef({ x: 0, y: 0 });
  const grabCurrent = useRef({ x: 0, y: 0 });
  const grabVel = useRef({ x: 0, y: 0 });
  const lastMoveSignX = useRef(0);
  const lastMoveSignY = useRef(0);
  const shakeImpulseRef = useRef(0);
  const lastShakeSoundAt = useRef(0);

  const rotTargetY = useRef(0.24);
  const rotCurrentY = useRef(0.24);
  const rotCurrentX = useRef(0.10);
  const ribbonAnimRef = useRef(ribbonUntied ? 1 : 0);
  const lidAnimRef = useRef(lidOpened ? 1 : 0);
  const itemRiseRef = useRef(lidOpened ? 1 : 0);
  const paperPeelOutRef = useRef(0);

  const lastDragX = useRef(0);
  const lastDragY = useRef(0);
  const isPointerDown = useRef(false);
  const ribbonDragAccum = useRef(0);
  const lidDragAccum = useRef(0);
  const lastTearSoundAt = useRef(0);
  const lastMaskScanAt = useRef(0);
  const stageTimer = useRef<number | null>(null);

  const paper = useMemo(() => getPaperTextures(gift.paperStyle), [gift.paperStyle]);
  const tagTex = useMemo(
    () => getGiftTagTexture(gift.toLabel, gift.fromLabel, gift.tagSubtitle, gift.from === 'mom'),
    [gift],
  );
  const glowTex = useMemo(() => getGlowSpriteTexture(), []);

  // Dynamic organic tear mask canvas (black = intact wrapping paper, white = ripped open!)
  const { maskCanvas, maskCtx, maskTex } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = MASK_SIZE;
    c.height = MASK_SIZE;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return { maskCanvas: c, maskCtx: ctx, maskTex: tex };
  }, [gift.id]);

  // Subdivided continuous wrapping shell around the entire gift box (NOT separate blocks!)
  const paperShellGeo = useMemo(() => {
    return new THREE.BoxGeometry(1.09, 0.78, 1.09, 26, 20, 26);
  }, []);

  // Custom GLSL Organic Tearing Shader with jagged fibrous white paper edge & 3D edge curling
  const paperTearMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uPaperMap: { value: paper.map },
        uTearMask: { value: maskTex },
        uTime: { value: 0 },
        uLightDir: { value: new THREE.Vector3(0.45, 0.75, 0.55).normalize() },
        uFade: { value: 1.0 },
      },
      vertexShader: `
        uniform sampler2D uTearMask;
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vPosW;
        varying float vTear;

        void main() {
          vUv = uv;
          float m = texture2D(uTearMask, uv).r;
          vTear = m;
          // Curled organic lifting along freshly ripped borders!
          float curlZone = smoothstep(0.08, 0.45, m) * (1.0 - smoothstep(0.50, 0.78, m));
          float crinkle = sin(position.x * 26.0 + position.y * 22.0 + position.z * 24.0) * 0.012 * curlZone;
          vec3 displaced = position + normal * (curlZone * 0.11 + crinkle);

          vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
          vPosW = worldPos.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uPaperMap;
        uniform sampler2D uTearMask;
        uniform vec3 uLightDir;
        uniform float uFade;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vPosW;
        varying float vTear;

        // Cheap hash noise for authentic jagged fibrous paper fibers
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          float m = texture2D(uTearMask, vUv).r;
          float n1 = vnoise(vUv * 48.0);
          float n2 = vnoise(vUv * 125.0);
          float fiberNoise = (n1 * 0.65 + n2 * 0.35 - 0.5) * 0.24;
          float ragged = m + fiberNoise;

          // Fully ripped hole -> discard so the real gift box shows through cleanly!
          if (ragged > 0.60) discard;

          vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
          float diff = max(dot(N, uLightDir), 0.0);
          vec3 V = normalize(cameraPosition - vPosW);
          vec3 H = normalize(uLightDir + V);
          float spec = pow(max(dot(N, H), 0.0), 28.0);

          vec3 paperCol = texture2D(uPaperMap, vUv * vec2(2.0, 1.4)).rgb;
          // Inside of wrapping paper is soft matte white fiber
          if (!gl_FrontFacing) {
            paperCol = vec3(0.95, 0.92, 0.87);
          }

          // White fibrous torn edge fringe right around the rip boundary!
          float edgeMask = smoothstep(0.32, 0.44, ragged);
          vec3 fiberCol = vec3(0.96, 0.93, 0.88) * (0.90 + 0.14 * n2);
          vec3 baseCol = mix(paperCol, fiberCol, edgeMask);

          // Soft ambient + warm key + subtle gold foil sparkle
          vec3 lit = baseCol * (0.48 + diff * 0.72) + vec3(1.0, 0.92, 0.76) * spec * 0.28 * (1.0 - edgeMask);
          // Tiny crease shadow just inside the rip edge
          lit *= (1.0 - smoothstep(0.22, 0.34, ragged) * (1.0 - edgeMask) * 0.18);

          gl_FragColor = vec4(lit, uFade);
        }
      `,
      side: THREE.DoubleSide,
      transparent: true,
    });
  }, [paper.map, maskTex]);

  // Clone GLB parts with crisp PBR materials
  const baseScene = useMemo(() => {
    const c = baseGltf.scene.clone(true);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        m.material = m.name.includes('Liner')
          ? new THREE.MeshStandardMaterial({ color: '#eac675', roughness: 0.45, metalness: 0.42 })
          : new THREE.MeshStandardMaterial({ color: gift.boxColor, roughness: 0.42, metalness: 0.14 });
      }
    });
    return c;
  }, [baseGltf, gift.boxColor]);

  const lidScene = useMemo(() => {
    const c = lidGltf.scene.clone(true);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        m.material = new THREE.MeshStandardMaterial({ color: gift.boxColor, roughness: 0.40, metalness: 0.16 });
      }
    });
    return c;
  }, [lidGltf, gift.boxColor]);

  const bowScene = useMemo(() => {
    const c = bowGltf.scene.clone(true);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = true;
        m.material = new THREE.MeshStandardMaterial({
          color: gift.ribbonColor,
          roughness: 0.24,
          metalness: 0.56,
          emissive: gift.ribbonColor,
          emissiveIntensity: 0.08,
        });
      }
    });
    return c;
  }, [bowGltf, gift.ribbonColor]);

  const tagScene = useMemo(() => {
    const c = tagGltf.scene.clone(true);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        if (m.name.includes('Card')) {
          m.material = new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.62 });
        }
      }
    });
    return c;
  }, [tagGltf, tagTex]);

  const itemScene = useMemo(() => {
    const c = itemGltf.scene.clone(true);
    c.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        const srcMat = m.material as THREE.MeshStandardMaterial;
        const mat = srcMat.clone();
        // Tame specular/clearcoat reflectivity so pastel & white gifts keep their true colors
        if (mat.metalness < 0.5) {
          mat.roughness = Math.max(mat.roughness, 0.44);
          mat.envMapIntensity = 0.65;
          if (mat instanceof THREE.MeshPhysicalMaterial) {
            mat.clearcoat = Math.min(mat.clearcoat, 0.15);
          }
        }
        if (m.name.includes('Sheer') || m.name.includes('Cap')) {
          mat.transparent = true;
          if (m.name.includes('Cap')) {
            mat.opacity = 0.45;
          } else {
            mat.opacity = 0.52;
            mat.side = THREE.DoubleSide;
            mat.depthWrite = false;
          }
        }
        m.material = mat;
      }
    });
    return c;
  }, [itemGltf]);

  const sparkGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARK_COUNT * 3), 3));
    return g;
  }, []);

  useEffect(() => {
    return () => {
      if (stageTimer.current) window.clearTimeout(stageTimer.current);
      paperShellGeo.dispose();
      paperTearMaterial.dispose();
      maskTex.dispose();
    };
  }, [paperShellGeo, paperTearMaterial, maskTex]);

  useEffect(() => {
    if (shakePulse > 0) {
      shakeImpulseRef.current = 1.0;
      spawnSoundRing();
    }
  }, [shakePulse]);

  useEffect(() => {
    ribbonAnimRef.current = ribbonUntied ? 1 : 0;
    lidAnimRef.current = lidOpened ? 1 : 0;
    itemRiseRef.current = lidOpened ? 1 : 0;
    paperPeelOutRef.current = paperCleared ? 1 : 0;
    ribbonDragAccum.current = 0;
    lidDragAccum.current = 0;
    grabTarget.current = { x: 0, y: 0 };
    rotTargetY.current = 0.24;
  }, [gift.id, ribbonUntied, lidOpened, paperCleared]);

  useEffect(() => {
    if (lidOpened) {
      sparkActiveRef.current = true;
      sparkAgeRef.current = 0;
      const attr = sparkGeo.attributes.position as THREE.BufferAttribute;
      const pos = attr.array as Float32Array;
      const vel = sparkVelRef.current;
      for (let i = 0; i < SPARK_COUNT; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 0.65;
        pos[i * 3 + 1] = 0.62;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 0.65;
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.9 + Math.random() * 2.2;
        vel[i * 3] = Math.cos(angle) * speed;
        vel[i * 3 + 1] = 1.9 + Math.random() * 2.9;
        vel[i * 3 + 2] = Math.sin(angle) * speed;
      }
      attr.needsUpdate = true;
    }
  }, [lidOpened, sparkGeo]);

  /** Paint an organic jagged paper tear onto the dynamic mask canvas */
  const paintOrganicTear = (uv: THREE.Vector2) => {
    const cx = uv.x * MASK_SIZE;
    const cy = (1.0 - uv.y) * MASK_SIZE;

    maskCtx.save();
    // Outer soft grey halo lifts & curls the paper border in the vertex shader
    const grad = maskCtx.createRadialGradient(cx, cy, 8, cx, cy, 62);
    grad.addColorStop(0, 'rgba(255,255,255,0.96)');
    grad.addColorStop(0.55, 'rgba(220,220,220,0.72)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    maskCtx.fillStyle = grad;
    maskCtx.beginPath();
    maskCtx.arc(cx, cy, 62, 0, Math.PI * 2);
    maskCtx.fill();

    // Inner jagged polygonal rip silhouette for authentic fibrous tearing!
    maskCtx.fillStyle = 'rgba(255,255,255,0.98)';
    maskCtx.beginPath();
    const pts = 14;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = 24 + Math.random() * 24;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) maskCtx.moveTo(x, y);
      else maskCtx.lineTo(x, y);
    }
    maskCtx.closePath();
    maskCtx.fill();
    maskCtx.restore();
    maskTex.needsUpdate = true;

    // Sample torn ratio every ~140ms so performance stays 60 FPS on mobile
    const now = performance.now();
    if (now - lastMaskScanAt.current > 140) {
      lastMaskScanAt.current = now;
      const img = maskCtx.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data;
      let torn = 0;
      let total = 0;
      for (let i = 0; i < img.length; i += 64) {
        total++;
        if (img[i] > 145) torn++;
      }
      const ratio = Math.min(1, (torn / Math.max(1, total)) / 0.56);
      setTearRatio(ratio);
      if (ratio >= 0.92 && !paperCleared) {
        clearPaper();
        if (stageTimer.current) window.clearTimeout(stageTimer.current);
        stageTimer.current = window.setTimeout(() => setStage('open_lid'), 550);
      }
    }
  };

  const spawnPaperScraps = (origin: THREE.Vector3, outNormal: THREE.Vector3, count = 4) => {
    if (!scrapsGroupRef.current) return;
    const scrapGeo = new THREE.PlaneGeometry(0.14, 0.11, 2, 2);
    const pa = scrapGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      pa.setX(i, pa.getX(i) * (0.65 + Math.random() * 0.7));
      pa.setY(i, pa.getY(i) * (0.65 + Math.random() * 0.7));
      pa.setZ(i, (Math.random() - 0.5) * 0.045);
    }
    scrapGeo.computeVertexNormals();

    for (let k = 0; k < count; k++) {
      const mat =
        k % 3 === 0
          ? new THREE.MeshStandardMaterial({ color: '#f4eee2', roughness: 0.92, side: THREE.DoubleSide })
          : new THREE.MeshStandardMaterial({ map: paper.map, roughness: 0.75, metalness: 0.2, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(scrapGeo, mat);
      mesh.position.copy(origin);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      scrapsGroupRef.current.add(mesh);

      const vel = outNormal
        .clone()
        .multiplyScalar(1.1 + Math.random() * 1.2)
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6));
      scrapsRef.current.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
        life: 0,
        maxLife: 1.5 + Math.random() * 0.7,
      });
    }
  };

  // Unified pointer interaction for rotate, DIRECT GRAB-AND-SHAKE, untie, organic GLSL tear, and swipe-up lid open
  useEffect(() => {
    const dom = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const onDown = (e: PointerEvent) => {
      isPointerDown.current = true;
      lastDragX.current = e.clientX;
      lastDragY.current = e.clientY;
    };

    const onMove = (e: PointerEvent) => {
      if (!isPointerDown.current) return;
      const dx = e.clientX - lastDragX.current;
      const dy = e.clientY - lastDragY.current;
      const dist = Math.hypot(dx, dy);
      lastDragX.current = e.clientX;
      lastDragY.current = e.clientY;

      if (stage === 'inspect' || stage === 'guess' || stage === 'reveal') {
        rotTargetY.current += dx * 0.012;
      } else if (stage === 'shake') {
        // Grab and physically drag the gift box around!
        grabTarget.current.x = THREE.MathUtils.clamp(grabTarget.current.x + dx * 0.0085, -0.78, 0.78);
        grabTarget.current.y = THREE.MathUtils.clamp(grabTarget.current.y - dy * 0.0075, -0.45, 0.55);

        // Detect rapid direction reversals = real shaking!
        const sx = Math.abs(dx) > 4 ? Math.sign(dx) : 0;
        const sy = Math.abs(dy) > 4 ? Math.sign(dy) : 0;
        const flipped =
          (sx !== 0 && sx !== lastMoveSignX.current && Math.abs(dx) > 7) ||
          (sy !== 0 && sy !== lastMoveSignY.current && Math.abs(dy) > 7);
        if (sx !== 0) lastMoveSignX.current = sx;
        if (sy !== 0) lastMoveSignY.current = sy;

        if (flipped || dist > 26) {
          const now = performance.now();
          if (now - lastShakeSoundAt.current > 210) {
            lastShakeSoundAt.current = now;
            holidayAudio.playShakeSound(gift.shakeSound);
            const prog = addShakeEnergy(0.21);
            if (prog >= 1.0) {
              if (stageTimer.current) window.clearTimeout(stageTimer.current);
              stageTimer.current = window.setTimeout(() => setStage('guess'), 950);
            }
          }
        }
      } else if (stage === 'unwrap_ribbon' && !ribbonUntied) {
        ribbonDragAccum.current += dist;
        rotTargetY.current += dx * 0.004;
        if (ribbonDragAccum.current > 78) {
          holidayAudio.playRibbonUntie();
          untieRibbon();
          if (stageTimer.current) window.clearTimeout(stageTimer.current);
          stageTimer.current = window.setTimeout(() => setStage('unwrap_paper'), 660);
        }
      } else if (stage === 'unwrap_paper' && !paperCleared) {
        const rect = dom.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);

        if (paperMeshRef.current) {
          const hits = raycaster.intersectObject(paperMeshRef.current, false);
          if (hits.length > 0 && hits[0].uv) {
            paintOrganicTear(hits[0].uv);
            const now = performance.now();
            if (now - lastTearSoundAt.current > 115) {
              holidayAudio.playPaperTear(Math.min(1.5, dist / 12));
              lastTearSoundAt.current = now;
              const nrm = hits[0].face ? hits[0].face.normal.clone() : new THREE.Vector3(0, 0, 1);
              spawnPaperScraps(hits[0].point, nrm, 3);
            }
            rotTargetY.current += dx * 0.004;
          } else {
            // Dragging outside the paper rotates the gift to reach the sides/back
            rotTargetY.current += dx * 0.013;
          }
        }
      } else if (stage === 'open_lid' && !lidOpened) {
        if (dy < -2) {
          lidDragAccum.current += -dy;
          if (lidDragAccum.current > 46) {
            holidayAudio.playBoxOpen();
            openLid();
            if (stageTimer.current) window.clearTimeout(stageTimer.current);
            stageTimer.current = window.setTimeout(() => {
              holidayAudio.playMagicReveal();
              setStage('reveal');
            }, 950);
          }
        }
      }
    };

    const onUp = () => {
      isPointerDown.current = false;
      // Gently snap gift back to center after letting go!
      grabTarget.current.x = 0;
      grabTarget.current.y = 0;
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [gl, camera, stage, gift.shakeSound, ribbonUntied, paperCleared, lidOpened, addShakeEnergy, untieRibbon, clearPaper, openLid, setStage]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    paperTearMaterial.uniforms.uTime.value = t;

    if (rootRef.current) {
      const targetY = stage === 'reveal' || lidOpened ? 0.14 : 1.02 + Math.sin(t * 1.45) * 0.04;
      rootRef.current.position.y = THREE.MathUtils.lerp(rootRef.current.position.y, targetY, 0.08);
    }

    // Spring grab physics for realistic physical shaking!
    const stiffness = isPointerDown.current && stage === 'shake' ? 28 : 11;
    const damping = isPointerDown.current && stage === 'shake' ? 7.5 : 5.5;
    const ax = (grabTarget.current.x - grabCurrent.current.x) * stiffness - grabVel.current.x * damping;
    const ay = (grabTarget.current.y - grabCurrent.current.y) * stiffness - grabVel.current.y * damping;
    grabVel.current.x += ax * dt;
    grabVel.current.y += ay * dt;
    grabCurrent.current.x += grabVel.current.x * dt;
    grabCurrent.current.y += grabVel.current.y * dt;

    if (boxWrapRef.current) {
      if ((stage === 'guess' || stage === 'reveal') && !isPointerDown.current) {
        rotTargetY.current += dt * 0.25;
      }
      rotCurrentY.current = THREE.MathUtils.lerp(rotCurrentY.current, rotTargetY.current, 0.14);
      const targetRotX = stage === 'unwrap_paper' ? 0.22 : stage === 'open_lid' ? 0.16 : 0.12;
      rotCurrentX.current = THREE.MathUtils.lerp(rotCurrentX.current, targetRotX, 0.08);

      let extraZ = 0;
      if (shakeImpulseRef.current > 0.01) {
        extraZ = Math.sin(t * 48) * 0.18 * shakeImpulseRef.current;
        shakeImpulseRef.current *= Math.pow(0.06, dt);
      }

      boxWrapRef.current.position.set(grabCurrent.current.x, grabCurrent.current.y, 0);
      boxWrapRef.current.rotation.set(
        rotCurrentX.current - grabVel.current.y * 0.08,
        rotCurrentY.current,
        -grabVel.current.x * 0.14 + extraZ,
      );
    }

    if (tagRef.current) {
      const swing = Math.sin(t * 2.2) * 0.07 + grabVel.current.x * 0.25 + shakeImpulseRef.current * Math.sin(t * 46) * 0.35;
      tagRef.current.rotation.z = -0.14 + swing;
      tagRef.current.visible = !ribbonUntied;
    }

    if (ribbonGroupRef.current) {
      ribbonAnimRef.current = THREE.MathUtils.lerp(ribbonAnimRef.current, ribbonUntied ? 1 : 0, 0.10);
      const u = ribbonAnimRef.current;
      ribbonGroupRef.current.position.y = u * 1.15;
      ribbonGroupRef.current.scale.setScalar(Math.max(0.001, 1.0 - u * 0.65));
      ribbonGroupRef.current.rotation.y = u * 1.8;
      ribbonGroupRef.current.visible = u < 0.94;
    }

    // Fade out wrapping paper smoothly once ripped off
    if (paperMeshRef.current) {
      paperPeelOutRef.current = THREE.MathUtils.lerp(paperPeelOutRef.current, paperCleared ? 1 : 0, 0.08);
      paperTearMaterial.uniforms.uFade.value = Math.max(0, 1 - paperPeelOutRef.current);
      paperMeshRef.current.visible = paperPeelOutRef.current < 0.96 && stage !== 'open_lid' && stage !== 'reveal';
    }

    if (lidPivotRef.current) {
      lidAnimRef.current = THREE.MathUtils.lerp(lidAnimRef.current, lidOpened ? 1 : 0, 0.08);
      const u = lidAnimRef.current;
      lidPivotRef.current.rotation.x = -u * 2.15;
      lidPivotRef.current.position.y = 0.56 + u * 0.22;
      lidPivotRef.current.position.z = -0.52 - u * 0.18;
      if (stage === 'open_lid' && !lidOpened) {
        lidPivotRef.current.position.y += Math.abs(Math.sin(t * 4.5)) * 0.048;
      }
    }

    // Real 3D gift model rises gently just ABOVE the opened box — centered cleanly inside mobile portrait frame!
    if (itemRevealRef.current) {
      itemRiseRef.current = THREE.MathUtils.lerp(itemRiseRef.current, lidOpened ? 1 : 0, 0.065);
      const u = itemRiseRef.current;
      itemRevealRef.current.visible = u > 0.04;
      itemRevealRef.current.position.y = 0.30 + u * 0.58 + (u > 0.85 ? Math.sin(t * 2.0) * 0.03 : 0);
      itemRevealRef.current.scale.setScalar(Math.max(0.01, u * gift.modelScale * 0.88));
      itemRevealRef.current.rotation.y = t * 0.65;
    }

    if (beamRef.current) {
      const mat = beamRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
        mat.uniforms.uOpacity.value,
        lidOpened ? 0.20 + Math.sin(t * 2.6) * 0.03 : 0,
        0.08,
      );
      beamRef.current.visible = mat.uniforms.uOpacity.value > 0.01;
    }

    const rings = ringStateRef.current;
    for (let i = 0; i < SOUND_RING_POOL; i++) {
      const r = rings[i];
      if (!r.active) continue;
      r.age += dt;
      const m = ringMeshesRef.current[i];
      if (!m) continue;
      if (r.age >= 0.75) {
        r.active = false;
        m.visible = false;
      } else {
        m.visible = true;
        m.scale.setScalar(0.75 + r.age * 2.2);
        (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - r.age / 0.75) * 0.75);
      }
    }

    // Update flying paper scraps
    if (scrapsGroupRef.current && scrapsRef.current.length > 0) {
      const alive: ScrapParticle[] = [];
      for (const s of scrapsRef.current) {
        s.life += dt;
        if (s.life >= s.maxLife) {
          scrapsGroupRef.current.remove(s.mesh);
          (s.mesh.material as THREE.Material).dispose();
          continue;
        }
        s.vel.y -= 4.2 * dt;
        s.vel.multiplyScalar(0.985);
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.rotation.x += s.rotVel.x * dt;
        s.mesh.rotation.y += s.rotVel.y * dt;
        s.mesh.rotation.z += s.rotVel.z * dt;
        const fade = 1 - Math.max(0, (s.life - s.maxLife * 0.65) / (s.maxLife * 0.35));
        s.mesh.scale.setScalar(Math.max(0.01, fade));
        alive.push(s);
      }
      scrapsRef.current = alive;
    }

    // Golden explosion sparks on box open
    if (sparksRef.current && sparkActiveRef.current) {
      sparkAgeRef.current += dt;
      const attr = sparkGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const vel = sparkVelRef.current;
      for (let i = 0; i < SPARK_COUNT; i++) {
        vel[i * 3 + 1] -= 2.4 * dt;
        arr[i * 3] += vel[i * 3] * dt;
        arr[i * 3 + 1] += vel[i * 3 + 1] * dt;
        arr[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      attr.needsUpdate = true;
      const mat = sparksRef.current.material as THREE.PointsMaterial;
      mat.opacity = Math.max(0, 1 - sparkAgeRef.current / 2.2);
      if (sparkAgeRef.current > 2.2) sparkActiveRef.current = false;
    }
  });

  const heroScale: [number, number, number] =
    gift.shape === 'tall' ? [0.95, 1.30, 0.95] : gift.shape === 'wide' ? [1.24, 0.88, 1.02] : [1.08, 1.04, 1.08];

  return (
    <group ref={rootRef} position={[0, 1.02, 3.1]}>
      {/* Single consolidated warm studio key light (balanced so light-colored gifts never blow out) */}
      <pointLight position={[1.2, 2.2, 2.0]} color="#fff2d8" intensity={3.0} distance={8.5} decay={1.6} />

      <group ref={boxWrapRef} scale={heroScale}>
        {/* Rigid inner box */}
        <primitive object={baseScene} />

        {/* Hinged overlapping lid */}
        <group ref={lidPivotRef} position={[0, 0.56, -0.52]}>
          <group position={[0, 0, 0.52]}>
            <primitive object={lidScene} />
          </group>
        </group>

        {/* Continuous organic GLSL tearable wrapping paper shell */}
        <mesh
          ref={paperMeshRef}
          position={[0, 0.37, 0]}
          geometry={paperShellGeo}
          material={paperTearMaterial}
          castShadow
        />

        {/* Ribbon & sculpted 3D Satin Bow */}
        <group ref={ribbonGroupRef}>
          <mesh position={[0, 0.37, 0]} castShadow>
            <boxGeometry args={[0.145, 0.80, 1.12]} />
            <meshStandardMaterial color={gift.ribbonColor} roughness={0.24} metalness={0.56} />
          </mesh>
          <mesh position={[0, 0.37, 0]} castShadow>
            <boxGeometry args={[1.12, 0.80, 0.145]} />
            <meshStandardMaterial color={gift.ribbonColor} roughness={0.24} metalness={0.56} />
          </mesh>
          <group position={[0, 0.76, 0]} scale={[1.16, 1.16, 1.16]}>
            <primitive object={bowScene} />
          </group>
        </group>

        {/* Hanging Gift Tag */}
        <group ref={tagRef} position={[0.28, 0.56, 0.62]} rotation={[0.12, 0.15, -0.14]} scale={[1.18, 1.18, 1.18]}>
          <primitive object={tagScene} />
        </group>

        {/* 3D Soundwave ripple rings pool (0 React re-renders during shake!) */}
        {Array.from({ length: SOUND_RING_POOL }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              ringMeshesRef.current[i] = el;
            }}
            position={[0, 0.42, 0]}
            visible={false}
          >
            <ringGeometry args={[0.68, 0.74, 28]} />
            <meshBasicMaterial
              color="#ffe599"
              transparent
              opacity={0}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}

        {/* THE REAL 3D GIFT MODEL rising from inside the opened box! */}
        <group ref={itemRevealRef} position={[0, 0.4, 0]} visible={false}>
          <primitive object={itemScene} />
        </group>

        {/* Inner warm glow mounted only once the box is opened */}
        {lidOpened && (
          <pointLight
            position={[0, 0.48, 0]}
            color="#ffd988"
            intensity={1.1}
            distance={2.0}
            decay={2}
          />
        )}

        {/* Soft radial/vertical feathered golden light beam starting cleanly at the box rim (y=0.70) */}
        <mesh ref={beamRef} position={[0, 1.44, 0]} visible={false}>
          <cylinderGeometry args={[0.82, 0.34, 1.48, 28, 1, true]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            uniforms={{ uOpacity: { value: 0 } }}
            vertexShader={`
              varying vec2 vUv;
              varying vec3 vNormalV;
              varying vec3 vViewDir;
              void main() {
                vUv = uv;
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vNormalV = normalize(normalMatrix * normal);
                vViewDir = normalize(-mvPos.xyz);
                gl_Position = projectionMatrix * mvPos;
              }
            `}
            fragmentShader={`
              uniform float uOpacity;
              varying vec2 vUv;
              varying vec3 vNormalV;
              varying vec3 vViewDir;
              void main() {
                float vertFade = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
                float edgeSoft = pow(abs(dot(vNormalV, vViewDir)), 1.6);
                float a = vertFade * edgeSoft * uOpacity;
                gl_FragColor = vec4(vec3(1.0, 0.89, 0.60), a);
              }
            `}
          />
        </mesh>

        {/* Golden burst sparks */}
        <points ref={sparksRef} geometry={sparkGeo}>
          <pointsMaterial
            map={glowTex}
            color="#ffe28c"
            size={0.22}
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      </group>

      <group ref={scrapsGroupRef} />
    </group>
  );
}
