import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { useGiftStore } from '../store/useGiftStore';
import { holidayAudio } from '../utils/audio';
import { assetUrl, DRACO_PATH } from '../utils/assets';

export function ChristmasTree() {
  const gltf = useGLTF(assetUrl('models/christmas_tree.glb'), DRACO_PATH);
  const fairyMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const starMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const sparkleRef = useRef(0);
  const treeSparklePulse = useGiftStore((s) => s.treeSparklePulse);
  const triggerTreeSparkle = useGiftStore((s) => s.triggerTreeSparkle);

  useEffect(() => {
    if (treeSparklePulse > 0) sparkleRef.current = 1.0;
  }, [treeSparklePulse]);

  useEffect(() => {
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const isFoliage = mesh.name.includes('Foliage');
        const isTrunk = mesh.name.includes('Trunk');
        mesh.castShadow = isTrunk;
        mesh.receiveShadow = !isFoliage;

        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (isFoliage && mat) {
          // Radial upward normals make light wrap softly around the tree just like Blender EEVEE!
          const geo = mesh.geometry;
          const pAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
          const nAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
          if (pAttr && nAttr) {
            const v = new THREE.Vector3();
            for (let i = 0; i < pAttr.count; i++) {
              v.set(pAttr.getX(i), Math.max(0.35, pAttr.getY(i) * 0.45), pAttr.getZ(i)).normalize();
              nAttr.setXYZ(i, v.x, v.y, v.z);
            }
            nAttr.needsUpdate = true;
          }

          // MeshLambertMaterial is ~3x faster per fragment than PBR on overlapping alphaTest needles!
          const lambert = new THREE.MeshLambertMaterial({
            map: mat.map ?? null,
            color: mat.color ? mat.color.clone() : new THREE.Color('#ffffff'),
            alphaTest: 0.42,
            transparent: false,
            depthWrite: true,
            side: THREE.DoubleSide,
            emissive: new THREE.Color('#102619'),
            emissiveIntensity: 0.16,
          });
          lambert.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <normal_fragment_begin>',
              '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
            );
          };
          lambert.customProgramCacheKey = () => 'pine-foliage-lambert-v1';
          lambert.needsUpdate = true;
          mesh.material = lambert;
          return;
        }
        if (mesh.name.includes('FairyLights') && mat) {
          mat.toneMapped = false;
          fairyMatRef.current = mat;
        }
        if (mesh.name.includes('StarTopper') && mat) {
          mat.toneMapped = false;
          starMatRef.current = mat;
        }
      }
    });
  }, [gltf]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    if (sparkleRef.current > 0) {
      sparkleRef.current = Math.max(0, sparkleRef.current - dt * 0.9);
    }
    const boost = sparkleRef.current;

    if (fairyMatRef.current) {
      fairyMatRef.current.emissiveIntensity =
        4.8 + Math.sin(t * 2.4) * 1.15 + Math.sin(t * 5.1) * 0.4 + boost * 4.5;
    }
    if (starMatRef.current) {
      starMatRef.current.emissiveIntensity = 4.0 + Math.sin(t * 1.8) * 0.8 + boost * 5.2;
    }
    if (lightRef.current) {
      lightRef.current.intensity = 3.0 + Math.sin(t * 2.2) * 0.4 + boost * 2.8;
    }
  });

  return (
    <group
      position={[0, 0, -0.25]}
      onClick={(e) => {
        e.stopPropagation();
        holidayAudio.unlock();
        holidayAudio.playMagicReveal();
        triggerTreeSparkle();
      }}
    >
      <primitive object={gltf.scene} />
      {/* Single consolidated warm central glow (replaces 4 separate pointLights) */}
      <pointLight
        ref={lightRef}
        position={[0, 1.55, 1.35]}
        color="#ffd690"
        intensity={3.0}
        distance={7.5}
        decay={1.55}
      />
    </group>
  );
}

useGLTF.preload(assetUrl('models/christmas_tree.glb'), DRACO_PATH);
