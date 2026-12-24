import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer, OrbitControls, useProgress } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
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
import {
  getQualityConfig,
  isMobileDevice,
  isPerfDebugEnabled,
  type QualityConfig,
  type QualityTier,
} from '../utils/perf';

interface PerfStats {
  fps: number;
  calls: number;
  triangles: number;
}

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

/**
 * Static shadow-map caching: eliminates a full duplicate geometry + fragment shadow pass
 * every single frame on mid/entry-level mobile GPUs (like ARM Mali-G57 in the Vivo Y21D)!
 * Re-bakes only when gifts appear/disappear or open/close.
 */
function ShadowCacheController() {
  const { gl } = useThree();
  const selectedGiftId = useGiftStore((s) => s.selectedGiftId);
  const openedCount = useGiftStore((s) => s.openedIds.length);
  const stage = useGiftStore((s) => s.stage);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    const t1 = window.setTimeout(() => {
      gl.shadowMap.needsUpdate = true;
    }, 350);
    const t2 = window.setTimeout(() => {
      gl.shadowMap.needsUpdate = true;
    }, 1100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [gl, selectedGiftId, openedCount, stage]);

  return null;
}

/**
 * Invisible adaptive performance controller.
 * Drops low-res Bloom resolution first (keeping main canvas DPR crisp!),
 * and only disables EffectComposer as last resort (enabling native hardware MSAA!).
 */
function AdaptivePerformance({
  quality,
  onStepDown,
  onStats,
  debug,
}: {
  quality: QualityConfig;
  onStepDown: () => void;
  onStats?: (s: PerfStats) => void;
  debug: boolean;
}) {
  const { gl } = useThree();
  const accumRef = useRef(0);
  const framesRef = useRef(0);
  const warmupRef = useRef(2.0);
  const lastCallsRef = useRef(0);
  const lastTrisRef = useRef(0);

  // Track peak draw/triangle count even when EffectComposer runs in priority 1
  useEffect(() => {
    if (!debug) return;
    const orig = gl.render.bind(gl);
    const wrapped: typeof gl.render = (scene, cam) => {
      orig(scene, cam);
      if (gl.info.render.triangles > 100) {
        lastCallsRef.current = gl.info.render.calls;
        lastTrisRef.current = gl.info.render.triangles;
      }
    };
    gl.render = wrapped;
    return () => {
      gl.render = orig;
    };
  }, [gl, debug]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.25);
    if (warmupRef.current > 0) {
      warmupRef.current -= dt;
      return;
    }
    accumRef.current += dt;
    framesRef.current += 1;

    if (accumRef.current >= 1.5) {
      const fps = Math.round(framesRef.current / accumRef.current);
      if (debug && onStats) {
        onStats({
          fps,
          calls: lastCallsRef.current || gl.info.render.calls,
          triangles: lastTrisRef.current || gl.info.render.triangles,
        });
      }
      if (quality.tier === 'balanced' && fps < 32) {
        onStepDown();
      } else if (quality.tier === 'lite' && quality.bloomEnabled && fps < 24) {
        onStepDown();
      }
      accumRef.current = 0;
      framesRef.current = 0;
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

function SceneContent({
  quality,
  onStepDown,
  onStats,
  debug,
}: {
  quality: QualityConfig;
  onStepDown: () => void;
  onStats: (s: PerfStats) => void;
  debug: boolean;
}) {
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

      <hemisphereLight args={['#a9d0ff', '#1e2c48', 0.92]} />
      <directionalLight
        castShadow
        position={[3.8, 6.2, 5.2]}
        intensity={1.38}
        color="#dbeaff"
        shadow-mapSize={quality.shadowMapSize}
        shadow-camera-near={0.5}
        shadow-camera-far={18}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={5}
        shadow-camera-bottom={-1.5}
        shadow-bias={-0.0006}
      />

      {/* Instant 64px procedural IBL (zero network HDR fetch, fast PMREM bake) */}
      <Environment resolution={64} frames={1} environmentIntensity={0.85}>
        <Lightformer
          form="ring"
          intensity={1.6}
          color="#b4d6ff"
          position={[3.2, 6.2, -5.8]}
          scale={8}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="circle"
          intensity={2.2}
          color="#ffd690"
          position={[0, 2.2, 3.5]}
          scale={5}
          target={[0, 1, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.9}
          color="#6d8cb8"
          position={[0, -3, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[16, 16, 1]}
        />
      </Environment>

      <Suspense fallback={<LoadingOverlay />}>
        <Environments />
        <ChristmasTree />
        <SnowAndMagic snowCount={quality.snowCount} dustCount={quality.dustCount} />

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
      <ShadowCacheController />
      <AdaptivePerformance quality={quality} onStepDown={onStepDown} onStats={onStats} debug={debug} />

      {quality.bloomEnabled && (
        <EffectComposer multisampling={0}>
          <Bloom
            mipmapBlur
            luminanceThreshold={0.88}
            intensity={0.62}
            levels={quality.bloomLevels}
            resolutionScale={quality.bloomScale}
          />
        </EffectComposer>
      )}
    </>
  );
}

export function SceneCanvas() {
  const isMobile = isMobileDevice();
  const debug = isPerfDebugEnabled();
  const isPortrait =
    typeof window !== 'undefined' && window.innerWidth / Math.max(window.innerHeight, 1) < 0.85;

  const [tier, setTier] = useState<QualityTier>(isMobile ? 'balanced' : 'high');
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [stats, setStats] = useState<PerfStats>({ fps: 0, calls: 0, triangles: 0 });

  const quality = getQualityConfig(tier, bloomEnabled);

  const handleStepDown = useCallback(() => {
    setTier((curr) => {
      if (curr === 'high') return 'balanced';
      if (curr === 'balanced') return 'lite';
      setBloomEnabled(false);
      return curr;
    });
  }, []);

  return (
    <div className="canvas-shell">
      <Canvas
        shadows
        dpr={quality.dpr}
        camera={{
          position: [0, 1.85, isPortrait ? 6.5 : 4.95],
          fov: isPortrait ? 50 : 42,
          near: 0.1,
          far: 90,
        }}
        gl={{
          // Keeps native hardware TBDR MSAA ready (free when EffectComposer is off!)
          antialias: true,
          powerPreference: 'high-performance',
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
      >
        <SceneContent quality={quality} onStepDown={handleStepDown} onStats={setStats} debug={debug} />
      </Canvas>

      {/* Zero-cost CSS vignette replacing the postprocessing Vignette pass */}
      <div className="scene-vignette" aria-hidden="true" />

      {/* Optional live telemetry pill — only visible with ?perf=1 */}
      {debug && (
        <div className="perf-pill">
          {stats.fps} FPS · {quality.tier}
          {!quality.bloomEnabled ? ' (MSAA)' : ''} · DPR {quality.dpr.toFixed(2)} · {stats.calls} draws ·{' '}
          {Math.round(stats.triangles / 1000)}k tris
        </div>
      )}
    </div>
  );
}
