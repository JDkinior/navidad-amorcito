import React, { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { GiftItem } from '../data/gifts';
import { getGiftTagTexture, getPaperTextures } from '../utils/textures';
import { assetUrl, DRACO_PATH } from '../utils/assets';
import { isMobileDevice } from '../utils/perf';

// Shared static geometries across all 6 gift boxes (fewer GPU buffer allocations)
const SHARED_RIBBON_Z = new THREE.BoxGeometry(0.14, 0.74, 1.09);
const SHARED_RIBBON_X = new THREE.BoxGeometry(1.09, 0.74, 0.14);
const SHARED_RING_GEO = new THREE.RingGeometry(0.64, 0.76, 24);

interface GiftUnderTreeProps {
  gift: GiftItem;
  isOpened: boolean;
  isHidden: boolean;
  onSelect: (id: string) => void;
}

export function GiftUnderTree({ gift, isOpened, isHidden, onSelect }: GiftUnderTreeProps) {
  const baseGltf = useGLTF(assetUrl('models/gift_box_base.glb'), DRACO_PATH);
  const lidGltf = useGLTF(assetUrl('models/gift_box_lid.glb'), DRACO_PATH);
  const bowGltf = useGLTF(assetUrl('models/gift_bow.glb'), DRACO_PATH);
  const tagGltf = useGLTF(assetUrl('models/gift_tag.glb'), DRACO_PATH);

  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const paper = useMemo(() => getPaperTextures(gift.paperStyle), [gift.paperStyle]);
  const tagTex = useMemo(
    () => getGiftTagTexture(gift.toLabel, gift.fromLabel, gift.tagSubtitle, gift.from === 'mom'),
    [gift],
  );

  // Clone GLB scenes so each gift gets its own independent materials
  const isMobile = isMobileDevice();
  const baseScene = useMemo(() => {
    const clone = baseGltf.scene.clone(true);
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = !m.name.includes('Liner');
        m.receiveShadow = true;
        if (m.name.includes('Liner')) {
          m.material = new THREE.MeshStandardMaterial({
            color: '#e0ba67',
            roughness: 0.52,
            metalness: 0.35,
            emissive: isOpened ? '#ffd27a' : '#000000',
            emissiveIntensity: isOpened ? 0.72 : 0,
          });
        } else {
          m.material = isOpened
            ? new THREE.MeshStandardMaterial({
                color: gift.boxColor,
                roughness: 0.45,
                metalness: 0.08,
              })
            : new THREE.MeshStandardMaterial({
                map: paper.map,
                roughnessMap: paper.roughnessMap,
                bumpMap: isMobile ? null : paper.bumpMap,
                bumpScale: 0.015,
                roughness: 0.82,
                metalness: 0.22,
              });
        }
      }
    });
    return clone;
  }, [baseGltf, isOpened, gift.boxColor, paper, isMobile]);

  const lidScene = useMemo(() => {
    const clone = lidGltf.scene.clone(true);
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = !isMobile;
        m.receiveShadow = true;
        m.material = isOpened
          ? new THREE.MeshStandardMaterial({
              color: gift.boxColor,
              roughness: 0.42,
              metalness: 0.08,
            })
          : new THREE.MeshStandardMaterial({
              map: paper.map,
              roughnessMap: paper.roughnessMap,
              bumpMap: isMobile ? null : paper.bumpMap,
              bumpScale: 0.015,
              roughness: 0.82,
              metalness: 0.22,
            });
      }
    });
    return clone;
  }, [lidGltf, isOpened, gift.boxColor, paper, isMobile]);

  const bowScene = useMemo(() => {
    const clone = bowGltf.scene.clone(true);
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.castShadow = false;
        m.material = new THREE.MeshStandardMaterial({
          color: gift.ribbonColor,
          roughness: 0.28,
          metalness: 0.48,
        });
      }
    });
    return clone;
  }, [bowGltf, gift.ribbonColor]);

  const tagScene = useMemo(() => {
    const clone = tagGltf.scene.clone(true);
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        if (m.name.includes('Card')) {
          m.material = new THREE.MeshStandardMaterial({
            map: tagTex,
            roughness: 0.65,
          });
        }
      }
    });
    return clone;
  }, [tagGltf, tagTex]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + gift.order * 1.1;
    if (groupRef.current) {
      const targetY = gift.position[1] + (hovered && !isOpened ? 0.055 : 0);
      groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetY, 0.14);
      const sBoost = hovered ? 1.045 : 1.0;
      groupRef.current.scale.set(
        THREE.MathUtils.lerp(groupRef.current.scale.x, gift.scale[0] * sBoost, 0.14),
        THREE.MathUtils.lerp(groupRef.current.scale.y, gift.scale[1] * sBoost, 0.14),
        THREE.MathUtils.lerp(groupRef.current.scale.z, gift.scale[2] * sBoost, 0.14),
      );
    }
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isOpened ? 0.14 : (0.28 + Math.sin(t * 2.3) * 0.16) * (hovered ? 1.5 : 1.0);
    }
  });

  if (isHidden) return null;

  return (
    <group
      ref={groupRef}
      position={gift.position}
      rotation={[0, gift.rotationY, 0]}
      scale={gift.scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(gift.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Base box */}
      <primitive object={baseScene} />

      {/* Lid: neatly closed or tilted back when opened */}
      {isOpened ? (
        <group position={[0.18, 0.0, -0.78]} rotation={[0.42, 0.25, -0.18]}>
          <primitive object={lidScene} />
        </group>
      ) : (
        <group position={[0, 0.56, 0]}>
          <primitive object={lidScene} />
        </group>
      )}

      {/* Ribbon wraps (hidden once opened) */}
      {!isOpened && (
        <group>
          {/* Crossed ribbon straps */}
          <mesh position={[0, 0.37, 0]} geometry={SHARED_RIBBON_Z}>
            <meshStandardMaterial color={gift.ribbonColor} roughness={0.28} metalness={0.48} />
          </mesh>
          <mesh position={[0, 0.37, 0]} geometry={SHARED_RIBBON_X}>
            <meshStandardMaterial color={gift.ribbonColor} roughness={0.28} metalness={0.48} />
          </mesh>
          {/* Sculpted 3D Bow on top */}
          <group position={[0, 0.73, 0]} scale={[1.08, 1.08, 1.08]}>
            <primitive object={bowScene} />
          </group>
          {/* Hanging Gift Tag on front face */}
          <group position={[0.24, 0.54, 0.58]} rotation={[0.18, 0.2, -0.12]} scale={[0.92, 0.92, 0.92]}>
            <primitive object={tagScene} />
          </group>
        </group>
      )}

      {/* Inner warm glow handled via emissive Liner material (0 extra dynamic lights!) */}

      {/* Subtle golden fairy ring under the gift */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} geometry={SHARED_RING_GEO}>
        <meshBasicMaterial
          color={gift.from === 'mom' ? '#ff9db0' : '#ffe091'}
          transparent
          opacity={0.32}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

useGLTF.preload(assetUrl('models/gift_box_base.glb'), DRACO_PATH);
useGLTF.preload(assetUrl('models/gift_box_lid.glb'), DRACO_PATH);
useGLTF.preload(assetUrl('models/gift_bow.glb'), DRACO_PATH);
useGLTF.preload(assetUrl('models/gift_tag.glb'), DRACO_PATH);
