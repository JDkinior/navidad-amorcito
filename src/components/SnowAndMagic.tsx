import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SnowAndMagicProps {
  snowCount?: number;
  dustCount?: number;
}

/**
 * 100% GPU-driven snowfall & golden fireflies.
 * Static attributes uploaded ONCE on mount; only a single float uniform (uTime)
 * updates per frame — zero CPU particle loops or BufferAttribute re-uploads!
 */
export function SnowAndMagic({ snowCount = 520, dustCount = 85 }: SnowAndMagicProps) {
  const snowMatRef = useRef<THREE.ShaderMaterial>(null);
  const dustMatRef = useRef<THREE.ShaderMaterial>(null);

  const snowGeo = useMemo(() => {
    const pos = new Float32Array(snowCount * 3);
    const spd = new Float32Array(snowCount);
    const ph = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 15;
      pos[i * 3 + 1] = Math.random() * 8.6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 15;
      spd[i] = 0.34 + Math.random() * 0.50;
      ph[i] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    return g;
  }, [snowCount]);

  const dustGeo = useMemo(() => {
    const pos = new Float32Array(dustCount * 3);
    const ph = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      const r = 0.65 + Math.random() * 2.8;
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.25 + Math.random() * 3.2;
      pos[i * 3 + 2] = Math.sin(a) * r - 0.25;
      ph[i] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    return g;
  }, [dustCount]);

  const snowShader = useMemo(
    () => ({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.5) },
      },
      vertexShader: `
        attribute float aSpeed;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * aSpeed, 8.6) - 0.1;
          p.x += sin(uTime * 0.65 + aPhase) * 0.34;
          p.z += cos(uTime * 0.50 + aPhase * 1.3) * 0.18;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((28.0 * uPixelRatio) / max(-mv.z, 0.8), 2.0, 14.0);
          vAlpha = smoothstep(0.0, 0.6, p.y) * smoothstep(8.5, 6.8, p.y);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.06, d);
          gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), glow * 0.85 * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    [],
  );

  const dustShader = useMemo(
    () => ({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.5) },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * 0.04 + sin(uTime * 0.9 + aPhase) * 0.16, 3.3) + 0.25;
          p.x += cos(uTime * 0.65 + aPhase) * 0.14;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((32.0 * uPixelRatio) / max(-mv.z, 0.8), 2.5, 16.0);
          vTwinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase * 3.0);
        }
      `,
      fragmentShader: `
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.04, d);
          glow = glow * glow;
          gl_FragColor = vec4(vec3(1.0, 0.85, 0.54), glow * 0.92 * vTwinkle);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (snowMatRef.current) snowMatRef.current.uniforms.uTime.value = t;
    if (dustMatRef.current) dustMatRef.current.uniforms.uTime.value = t;
  });

  return (
    <group>
      <points geometry={snowGeo} frustumCulled={false}>
        <shaderMaterial ref={snowMatRef} args={[snowShader]} />
      </points>
      <points geometry={dustGeo} frustumCulled={false}>
        <shaderMaterial ref={dustMatRef} args={[dustShader]} />
      </points>
    </group>
  );
}
