import React, { Suspense, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, OrbitControls, useProgress } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { GIFTS } from '../data/gifts';
import { useGiftStore } from '../store/useGiftStore';
import { Environments } from './Environments';
import { ChristmasTree } from './ChristmasTree';
import { SnowAndMagic } from './SnowAndMagic';
import { GiftUnderTree } from './GiftUnderTree';
import { InteractiveGiftStage } from './InteractiveGiftStage';
import { holidayAudio } from '../utils/audio';

function CameraRig({ controlsRef }: { controlsRef: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera, size } = useThree();
  const selectedGiftId = useGiftStore((s) => s.selectedGiftId);
  const stage = useGiftStore((s) => s.stage);

  const isPortrait = size.width / Math.max(size.height, 1) < 0.85;
  const targetPos = useRef(new THREE.Vector3(0, 1.85, isPortrait ? 6.5 : 4.95));
  const targetLook = useRef(new THREE.Vector3(0, 1.24, -0.2));

  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const desiredFov = isPortrait ? (selectedGiftId ? 44 : 50) : selectedGiftId ? 38 : 42;
    if (Math.abs(cam.fov - desiredFov) > 0.1) {
      cam.fov = THREE.MathUtils.lerp(cam.fov, desiredFov, 0.08);
      cam.updateProjectionMatrix();
    }

    if (selectedGiftId) {
      targetPos.current.set(0, stage === 'reveal' ? 1.70 : 1.72, isPortrait ? 6.95 : 6.05);
      targetLook.current.set(0, stage === 'reveal' ? 0.86 : 1.32, 3.1);
      cam.position.lerp(targetPos.current, 0.075);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(targetLook.current, 0.09);
        controlsRef.current.update();
      } else {
        cam.lookAt(targetLook.current);
      }
    } else if (controlsRef.current) {
      targetLook.current.set(0, isPortrait ? 1.22 : 1.24, -0.15);
      controlsRef.current.target.lerp(targetLook.current, 0.06);
      if (cam.position.z < (isPortrait ? 4.9 : 3.7)) {
        cam.position.z = THREE.MathUtils.lerp(cam.position.z, isPortrait ? 6.5 : 4.95, 0.06);
      }
      controlsRef.current.update();
    }
  });

  return null;
}

function LoadingOverlay() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="loading-card">
        <div className="loading-title">Preparando tu bosque encantado… ✨</div>
        <div className="loading-bar">
          <div className="loading-fill" style={{ width: `${Math.round(progress)}%` }} />
        </div>
        <div className="loading-pct">{Math.round(progress)}%</div>
      </div>
    </Html>
  );
}

function SceneContent() {
  const selectedGiftId = useGiftStore((s) => s.selectedGiftId);
  const openedIds = useGiftStore((s) => s.openedIds);
  const selectGift = useGiftStore((s) => s.selectGift);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const activeGift = GIFTS.find((g) => g.id === selectedGiftId) ?? null;

  const handleSelectGift = (id: string) => {
    holidayAudio.unlock();
    holidayAudio.playSelectChime();
    selectGift(id);
  };

  return (
    <>
      <color attach="background" args={['#060d1e']} />
      <fog attach="fog" args={['#08142b', 9.0, 28]} />

      <hemisphereLight args={['#9bc8ff', '#1e2c48', 0.78]} />
      <directionalLight
        castShadow
        position={[3.8, 6.2, 5.2]}
        intensity={1.25}
        color="#dbeaff"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={18}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={5}
        shadow-camera-bottom={-1.5}
        shadow-bias={-0.0005}
      />

      <Environment preset="night" environmentIntensity={0.85} />

      <Suspense fallback={<LoadingOverlay />}>
        <Environments />
        <ChristmasTree />
        <SnowAndMagic />

        <group>
          {GIFTS.map((gift) => (
            <GiftUnderTree
              key={gift.id}
              gift={gift}
              isOpened={openedIds.includes(gift.id)}
              isHidden={selectedGiftId === gift.id}
              onSelect={handleSelectGift}
            />
          ))}
        </group>

        {activeGift && <InteractiveGiftStage gift={activeGift} />}
      </Suspense>

      <OrbitControls
        ref={controlsRef}
        enabled={!selectedGiftId}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        minDistance={3.2}
        maxDistance={8.8}
        minPolarAngle={0.95}
        maxPolarAngle={1.54}
        minAzimuthAngle={-0.95}
        maxAzimuthAngle={0.95}
      />
      <CameraRig controlsRef={controlsRef} />

      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={0.86} intensity={0.65} />
        <Vignette offset={0.24} darkness={0.50} />
      </EffectComposer>
    </>
  );
}

export function SceneCanvas() {
  const isPortrait =
    typeof window !== 'undefined' && window.innerWidth / Math.max(window.innerHeight, 1) < 0.85;

  return (
    <div className="canvas-shell">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{
          position: [0, 1.85, isPortrait ? 6.5 : 4.95],
          fov: isPortrait ? 50 : 42,
          near: 0.1,
          far: 90,
        }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
      >
        <SceneContent />
      </Canvas>
    </div>
  );
}
