import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getGlowSpriteTexture } from '../utils/textures';

export function SnowAndMagic() {
  const glowTex = useMemo(() => getGlowSpriteTexture(), []);
  const snowRef = useRef<THREE.Points>(null);
  const dustRef = useRef<THREE.Points>(null);

  const snowCount = 780;
  const { snowPositions, snowSpeeds, snowPhases } = useMemo(() => {
    const pos = new Float32Array(snowCount * 3);
    const spd = new Float32Array(snowCount);
    const ph = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 15;
      pos[i * 3 + 1] = Math.random() * 8.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 15;
      spd[i] = 0.32 + Math.random() * 0.52;
      ph[i] = Math.random() * Math.PI * 2;
    }
    return { snowPositions: pos, snowSpeeds: spd, snowPhases: ph };
  }, []);

  const dustCount = 110;
  const { dustPositions, dustPhases } = useMemo(() => {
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
    return { dustPositions: pos, dustPhases: ph };
  }, []);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;

    if (snowRef.current) {
      const attr = snowRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        arr[i * 3 + 1] -= snowSpeeds[i] * dt;
        arr[i * 3] += Math.sin(t * 0.65 + snowPhases[i]) * dt * 0.22;
        if (arr[i * 3 + 1] < -0.1) arr[i * 3 + 1] = 7.8 + Math.random() * 1.2;
      }
      attr.needsUpdate = true;
    }

    if (dustRef.current) {
      const attr = dustRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < dustCount; i++) {
        arr[i * 3 + 1] += Math.sin(t * 0.9 + dustPhases[i]) * dt * 0.14 + dt * 0.04;
        arr[i * 3] += Math.cos(t * 0.65 + dustPhases[i]) * dt * 0.08;
        if (arr[i * 3 + 1] > 3.55) arr[i * 3 + 1] = 0.25;
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <group>
      <points ref={snowRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[snowPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={glowTex}
          color="#edf4ff"
          size={0.115}
          transparent
          opacity={0.86}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      <points ref={dustRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dustPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={glowTex}
          color="#ffd98a"
          size={0.125}
          transparent
          opacity={0.88}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}
