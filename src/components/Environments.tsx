import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useGiftStore } from '../store/useGiftStore';
import { getGlowSpriteTexture } from '../utils/textures';
import { holidayAudio } from '../utils/audio';
import { assetUrl, DRACO_PATH } from '../utils/assets';

const RIPPLE_POOL_SIZE = 4;

/** Enchanted starry night sky dome — clickable to launch a shooting star! */
function EnchantedSky() {
  const auroraMatRef = useRef<THREE.ShaderMaterial>(null);
  const starRef = useRef<THREE.Mesh>(null);
  const starTrailRef = useRef<THREE.Mesh>(null);
  const shootingStarPulse = useGiftStore((s) => s.shootingStarPulse);
  const triggerShootingStar = useGiftStore((s) => s.triggerShootingStar);
  const shootAgeRef = useRef(99);

  useEffect(() => {
    if (shootingStarPulse > 0) {
      shootAgeRef.current = 0;
    }
  }, [shootingStarPulse]);

  const starsGeo = useMemo(() => {
    const count = 360;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 24 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r + 1.5;
      pos[i * 3 + 2] = -Math.abs(Math.sin(phi) * Math.sin(theta) * r) - 2.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);

  const glowTex = useMemo(() => getGlowSpriteTexture(), []);

  const skyShader = useMemo(
    () => ({
      uniforms: { uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vPos;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 dir = normalize(vPos);
          float h = clamp(dir.y * 1.15 + 0.08, 0.0, 1.0);
          vec3 horizon = vec3(0.09, 0.15, 0.30);
          vec3 mid = vec3(0.04, 0.08, 0.21);
          vec3 zenith = vec3(0.015, 0.025, 0.085);
          vec3 col = mix(horizon, mid, smoothstep(0.0, 0.38, h));
          col = mix(col, zenith, smoothstep(0.32, 0.95, h));

          float wave1 = sin(dir.x * 5.0 + uTime * 0.25 + sin(dir.z * 3.0) * 1.3);
          float band1 = exp(-pow((dir.y - 0.30 - wave1 * 0.055) * 8.0, 2.0));
          float band2 = exp(-pow((dir.y - 0.40 + sin(dir.x * 3.6 - uTime * 0.18) * 0.05) * 10.5, 2.0));
          float backMask = smoothstep(0.25, -0.45, dir.z);
          col += (vec3(0.14, 0.74, 0.58) * band1 * 0.30 + vec3(0.46, 0.38, 0.84) * band2 * 0.18) * backMask;

          vec3 grid = dir * 130.0;
          vec3 cell = floor(grid);
          vec3 f = fract(grid) - 0.5;
          float rnd = hash31(cell);
          if (rnd > 0.972 && dir.y > 0.04) {
            float d = length(f);
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 60.0);
            float star = smoothstep(0.18, 0.01, d) * twinkle;
            vec3 starCol = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.93, 0.78), fract(rnd * 17.3));
            col += starCol * star * 1.45;
          }

          vec3 moonDir = normalize(vec3(0.28, 0.36, -0.89));
          float moonDot = max(dot(dir, moonDir), 0.0);
          col += vec3(0.76, 0.88, 1.0) * pow(moonDot, 40.0) * 0.36;
          col += vec3(0.96, 0.98, 1.0) * smoothstep(0.9968, 0.9986, moonDot) * 1.35;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
    [],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (auroraMatRef.current) {
      auroraMatRef.current.uniforms.uTime.value += dt;
    }
    if (shootAgeRef.current < 1.8) {
      shootAgeRef.current += dt;
      const u = shootAgeRef.current / 1.4;
      const visible = u >= 0 && u <= 1;
      if (starRef.current && starTrailRef.current) {
        starRef.current.visible = visible;
        starTrailRef.current.visible = visible;
        const x = THREE.MathUtils.lerp(11, -11, u);
        const y = THREE.MathUtils.lerp(11.5, 4.2, u);
        starRef.current.position.set(x, y, -16);
        starTrailRef.current.position.set(x + 1.45, y + 0.48, -16);
        const mat = starTrailRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.sin(u * Math.PI) * 0.85;
      }
    } else if (starRef.current && starTrailRef.current) {
      starRef.current.visible = false;
      starTrailRef.current.visible = false;
    }
  });

  return (
    <group>
      <mesh
        renderOrder={-10}
        onClick={(e) => {
          e.stopPropagation();
          holidayAudio.unlock();
          holidayAudio.playMagicReveal();
          triggerShootingStar();
        }}
      >
        <sphereGeometry args={[42, 24, 18]} />
        <shaderMaterial ref={auroraMatRef} args={[skyShader]} />
      </mesh>
      <points geometry={starsGeo}>
        <pointsMaterial
          map={glowTex}
          color="#fff6dd"
          size={0.74}
          transparent
          opacity={0.98}
          fog={false}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
      <mesh ref={starRef} visible={false}>
        <sphereGeometry args={[0.16, 10, 10]} />
        <meshBasicMaterial color="#fff8d6" toneMapped={false} />
      </mesh>
      <mesh ref={starTrailRef} visible={false} rotation={[0, 0, -1.24]}>
        <coneGeometry args={[0.09, 3.2, 8]} />
        <meshBasicMaterial
          color="#ffd98a"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** Interactive burst of warm golden fireflies when clicking the vintage lamp */
function LampFireflies() {
  const pulse = useGiftStore((s) => s.lampBurstPulse);
  const glowTex = useMemo(() => getGlowSpriteTexture(), []);
  const ptsRef = useRef<THREE.Points>(null);
  const activeRef = useRef(false);
  const ageRef = useRef(0);
  const count = 24;
  const velsRef = useRef<Float32Array>(new Float32Array(count * 3));

  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  useEffect(() => {
    if (pulse <= 0) return;
    activeRef.current = true;
    ageRef.current = 0;
    const attr = geo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < count; i++) {
      arr[i * 3] = -1.65 + (Math.random() - 0.5) * 0.25;
      arr[i * 3 + 1] = 2.85 + (Math.random() - 0.5) * 0.2;
      arr[i * 3 + 2] = -2.25 + (Math.random() - 0.5) * 0.25;
      velsRef.current[i * 3] = (Math.random() - 0.5) * 1.4;
      velsRef.current[i * 3 + 1] = 0.5 + Math.random() * 1.2;
      velsRef.current[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
    }
    attr.needsUpdate = true;
  }, [pulse, geo]);

  useFrame((_, delta) => {
    if (!activeRef.current || !ptsRef.current) return;
    const dt = Math.min(delta, 0.05);
    ageRef.current += dt;
    const attr = geo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < count; i++) {
      arr[i * 3] += velsRef.current[i * 3] * dt;
      arr[i * 3 + 1] += velsRef.current[i * 3 + 1] * dt;
      arr[i * 3 + 2] += velsRef.current[i * 3 + 2] * dt;
    }
    attr.needsUpdate = true;
    const mat = ptsRef.current.material as THREE.PointsMaterial;
    mat.opacity = Math.max(0, 1 - ageRef.current / 2.2);
    if (ageRef.current > 2.2) activeRef.current = false;
  });

  return (
    <points ref={ptsRef} geometry={geo}>
      <pointsMaterial
        map={glowTex}
        color="#ffe188"
        size={0.22}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

export function Environments() {
  const forestGltf = useGLTF(assetUrl('models/magic_forest.glb'), DRACO_PATH);
  const lampLightRef = useRef<THREE.PointLight>(null);
  const lampBoostRef = useRef(0);
  const lampBurstPulse = useGiftStore((s) => s.lampBurstPulse);
  const triggerLampBurst = useGiftStore((s) => s.triggerLampBurst);
  const glowTex = useMemo(() => getGlowSpriteTexture(), []);

  // Zero-re-render fixed pool of snow tap ripples
  const rippleMeshesRef = useRef<Array<THREE.Mesh | null>>([]);
  const rippleStateRef = useRef(
    Array.from({ length: RIPPLE_POOL_SIZE }, () => ({ active: false, age: 0 })),
  );
  const rippleCursorRef = useRef(0);

  useEffect(() => {
    if (lampBurstPulse > 0) {
      lampBoostRef.current = 1.0;
    }
  }, [lampBurstPulse]);

  useEffect(() => {
    forestGltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const isFoliage = mesh.name.includes('Pines');
        const isGround = mesh.name.includes('SnowGround');
        mesh.receiveShadow = isGround;
        mesh.castShadow = !isGround && !isFoliage && !mesh.name.includes('LampGlow') && !mesh.name.includes('Fence') && !mesh.name.includes('Snow');

        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (isFoliage && mat) {
          const geo = mesh.geometry;
          const nAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
          if (nAttr) {
            const v = new THREE.Vector3();
            for (let i = 0; i < nAttr.count; i++) {
              v.set(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
              v.multiplyScalar(0.35).add(new THREE.Vector3(0, 0.85, 0.25)).normalize();
              nAttr.setXYZ(i, v.x, v.y, v.z);
            }
            nAttr.needsUpdate = true;
          }
          const lambert = new THREE.MeshLambertMaterial({
            map: mat.map ?? null,
            color: mat.color ? mat.color.clone() : new THREE.Color('#ffffff'),
            alphaTest: 0.42,
            transparent: false,
            depthWrite: true,
            side: THREE.DoubleSide,
            emissive: new THREE.Color('#182a2c'),
            emissiveIntensity: 0.14,
          });
          lambert.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <normal_fragment_begin>',
              '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
            );
          };
          lambert.customProgramCacheKey = () => 'forest-pine-lambert-v1';
          lambert.needsUpdate = true;
          mesh.material = lambert;
          return;
        }
        if (isGround && mat) {
          mesh.material = new THREE.MeshLambertMaterial({
            color: mat.color ? mat.color.clone() : new THREE.Color('#cfdcf0'),
            map: mat.map ?? null,
          });
          return;
        }
        if (mesh.name.includes('LampGlow') && mat) {
          mat.toneMapped = false;
        }
      }
    });
  }, [forestGltf]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    if (lampBoostRef.current > 0) {
      lampBoostRef.current = Math.max(0, lampBoostRef.current - dt * 0.7);
    }
    if (lampLightRef.current) {
      lampLightRef.current.intensity = 6.5 + Math.sin(t * 2.5) * 0.4 + lampBoostRef.current * 5.0;
    }
    const states = rippleStateRef.current;
    for (let i = 0; i < RIPPLE_POOL_SIZE; i++) {
      const s = states[i];
      if (!s.active) continue;
      s.age += dt;
      const m = rippleMeshesRef.current[i];
      if (!m) continue;
      if (s.age >= 1.1) {
        s.active = false;
        m.visible = false;
      } else {
        m.visible = true;
        m.scale.setScalar(0.25 + s.age * 1.4);
        (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - s.age / 1.1) * 0.65);
      }
    }
  });

  const handleForestClick = (e: ThreeEvent<MouseEvent>) => {
    const name = e.object.name || '';
    if (name.includes('Lamp') || name.includes('Glow')) {
      e.stopPropagation();
      holidayAudio.unlock();
      holidayAudio.playSelectChime();
      triggerLampBurst();
    } else if (name.includes('SnowGround')) {
      e.stopPropagation();
      holidayAudio.unlock();
      holidayAudio.playSelectChime();
      const idx = rippleCursorRef.current % RIPPLE_POOL_SIZE;
      rippleCursorRef.current += 1;
      const st = rippleStateRef.current[idx];
      st.active = true;
      st.age = 0;
      const m = rippleMeshesRef.current[idx];
      if (m) {
        m.position.set(e.point.x, 0.03, e.point.z);
        m.visible = true;
        m.scale.setScalar(0.25);
      }
    }
  };

  return (
    <group>
      <EnchantedSky />
      <primitive object={forestGltf.scene} onClick={handleForestClick} />
      <LampFireflies />

      {/* Ref-driven pooled ripples when tapping the snow (0 React re-renders) */}
      {Array.from({ length: RIPPLE_POOL_SIZE }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            rippleMeshesRef.current[i] = el;
          }}
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.35, 0.46, 28]} />
          <meshBasicMaterial
            color="#ffe599"
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Zero-cost additive warm ground glow pools for the small lanterns (replaces 2 pointLights) */}
      <mesh position={[1.68, 0.025, -1.38]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 2.5]} />
        <meshBasicMaterial
          map={glowTex}
          color="#ffc872"
          transparent
          opacity={0.42}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[-1.52, 0.025, -0.92]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.3, 2.3]} />
        <meshBasicMaterial
          map={glowTex}
          color="#ffc872"
          transparent
          opacity={0.38}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Main vintage fairy lamp post warm glow */}
      <pointLight
        ref={lampLightRef}
        position={[-1.65, 2.95, -2.25]}
        color="#ffd47e"
        intensity={6.5}
        distance={9.5}
        decay={1.55}
      />
    </group>
  );
}

useGLTF.preload(assetUrl('models/magic_forest.glb'), DRACO_PATH);
