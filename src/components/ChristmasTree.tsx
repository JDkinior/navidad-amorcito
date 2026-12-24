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
        mesh.castShadow = !mesh.name.includes('Skirt') && !mesh.name.includes('FairyLights') && !isFoliage;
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
          mat.alphaTest = 0.42;
          mat.transparent = false;
          mat.depthWrite = true;
          mat.side = THREE.DoubleSide;
          mat.roughness = 0.88;
          mat.emissive = new THREE.Color('#102619');
          mat.emissiveIntensity = 0.14;
          mat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <normal_fragment_begin>',
              '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
            );
          };
          mat.needsUpdate = true;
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
      lightRef.current.intensity = 2.0 + Math.sin(t * 2.2) * 0.35 + boost * 2.4;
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
      <pointLight
        ref={lightRef}
        position={[0, 1.55, 1.65]}
        color="#ffd690"
        intensity={2.0}
        distance={6.8}
        decay={1.65}
      />
      <pointLight position={[-1.4, 1.25, 0.9]} color="#ffcf82" intensity={1.15} distance={5.2} decay={1.8} />
      <pointLight position={[1.4, 1.25, 0.9]} color="#ffdca0" intensity={1.15} distance={5.2} decay={1.8} />
      <pointLight position={[0, 2.95, 0.15]} color="#ffe599" intensity={2.2} distance={4.2} decay={1.9} />
    </group>
  );
}

useGLTF.preload(assetUrl('models/christmas_tree.glb'), DRACO_PATH);
