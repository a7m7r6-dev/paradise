import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Float, Lightformer, RoundedBox, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';

function ParadiseSculpture({ pointer }: { pointer: React.MutableRefObject<{ x: number; y: number }> }) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const orbRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        pointer.current.x * 0.35 + Math.sin(t * 0.25) * 0.14,
        Math.min(1, delta * 2.5)
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        -pointer.current.y * 0.14 + 0.08,
        Math.min(1, delta * 2.5)
      );
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.22;
      ringRef.current.rotation.x = 0.65 + Math.sin(t * 0.35) * 0.08;
    }
    if (orbRef.current) {
      orbRef.current.position.y = 0.95 + Math.sin(t * 1.1) * 0.12;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.35, 0]}>
      {/* Warm Sand Architectural Pedestal (#D8C3A0) */}
      <mesh position={[0, -1.15, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[1.65, 1.82, 0.42, 48]} />
        <meshStandardMaterial color="#D8C3A0" roughness={0.62} metalness={0.04} />
      </mesh>

      {/* Secondary Light Sand Step */}
      <RoundedBox args={[1.55, 0.32, 1.55]} radius={0.08} smoothness={4} position={[-0.45, -0.78, 0.25]} castShadow receiveShadow>
        <meshStandardMaterial color="#EFE5D3" roughness={0.55} metalness={0.02} />
      </RoundedBox>

      {/* Deep Olive Sculptural Arch / Torus (#5B5E3C) */}
      <mesh position={[-0.18, 0.15, -0.38]} rotation={[0, 0.22, 0]} castShadow receiveShadow>
        <torusGeometry args={[1.18, 0.24, 32, 80, Math.PI]} />
        <meshStandardMaterial color="#5B5E3C" roughness={0.48} metalness={0.08} />
      </mesh>
      {/* Arch Left & Right Pillars */}
      <mesh position={[-1.33, -0.45, -0.13]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.24, 1.24, 32]} />
        <meshStandardMaterial color="#5B5E3C" roughness={0.48} metalness={0.08} />
      </mesh>
      <mesh position={[0.97, -0.45, -0.63]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.24, 1.24, 32]} />
        <meshStandardMaterial color="#5B5E3C" roughness={0.48} metalness={0.08} />
      </mesh>

      {/* Glossy Ceramic Olive Sphere */}
      <Float speed={1.6} rotationIntensity={0.2} floatIntensity={0.35}>
        <mesh position={[-0.48, -0.12, 0.32]} castShadow>
          <sphereGeometry args={[0.48, 48, 48]} />
          <meshPhysicalMaterial
            color="#5B5E3C"
            roughness={0.22}
            metalness={0.06}
            clearcoat={0.65}
            clearcoatRoughness={0.18}
          />
        </mesh>
      </Float>

      {/* Sculptural Sand Monolith */}
      <Float speed={1.2} rotationIntensity={0.15} floatIntensity={0.28}>
        <RoundedBox args={[0.68, 1.15, 0.42]} radius={0.12} smoothness={4} position={[0.62, -0.1, 0.25]} rotation={[0.05, -0.38, 0.04]} castShadow>
          <meshStandardMaterial color="#E6D5BA" roughness={0.38} metalness={0.05} />
        </RoundedBox>
      </Float>

      {/* Accent Sun Gold Orbital Ring (#FFD21F) */}
      <mesh ref={ringRef} position={[0.12, 0.28, 0.12]} castShadow>
        <torusGeometry args={[1.48, 0.042, 24, 100]} />
        <meshStandardMaterial
          color="#FFD21F"
          roughness={0.2}
          metalness={0.82}
          emissive="#FFD21F"
          emissiveIntensity={0.12}
        />
      </mesh>

      {/* Floating Sun Gold Accent Sphere (#FFD21F) */}
      <mesh ref={orbRef} position={[0.88, 0.95, 0.65]} castShadow>
        <sphereGeometry args={[0.17, 32, 32]} />
        <meshStandardMaterial
          color="#FFD21F"
          roughness={0.16}
          metalness={0.78}
          emissive="#FFD21F"
          emissiveIntensity={0.2}
        />
      </mesh>

      <ContactShadows
        position={[0, -1.36, 0]}
        opacity={0.38}
        scale={6.5}
        blur={2.2}
        far={3}
        color="#262818"
      />
    </group>
  );
}

class SceneErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

import { Hero3DFallback } from './Hero3DFallback';

export default function Hero3DScene() {
  const pointer = useRef({ x: 0, y: 0 });
  const [canRenderWebGL, setCanRenderWebGL] = useState(true);

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setCanRenderWebGL(false);
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) setCanRenderWebGL(false);
    } catch {
      setCanRenderWebGL(false);
    }
  }, []);

  const dpr = useMemo<[number, number]>(() => [1, 1.75], []);

  if (!canRenderWebGL) {
    return <Hero3DFallback />;
  }

  return (
    <SceneErrorBoundary fallback={<Hero3DFallback />}>
      <div
        className="relative h-full w-full min-h-[340px] md:min-h-[460px] rounded-[2rem] overflow-hidden cursor-grab active:cursor-grabbing"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pointer.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        }}
        onPointerLeave={() => {
          pointer.current.x = 0;
          pointer.current.y = 0;
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(251,248,242,0.85) 0%, rgba(239,229,211,0.52) 48%, rgba(216,195,160,0.08) 80%)',
          }}
        />
        <Canvas shadows dpr={dpr} camera={{ position: [0, 0.35, 5.1], fov: 38 }} gl={{ alpha: true, antialias: true }}>
          <ambientLight intensity={0.62} color="#FFF8EB" />
          <directionalLight
            position={[4, 6, 4]}
            intensity={1.55}
            color="#FFF4DA"
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <directionalLight position={[-4, 2, -2]} intensity={0.55} color="#D8C3A0" />
          <pointLight position={[1.5, 1.8, 2.2]} intensity={0.85} color="#FFD21F" />
          <Environment resolution={256} frames={1}>
            <Lightformer form="ring" intensity={1.8} position={[0, 6, 2]} scale={8} color="#FFF6E5" />
            <Lightformer form="circle" intensity={2.2} position={[5, 2, 3]} scale={4} color="#FFE580" />
            <Lightformer form="rect" intensity={0.9} position={[-5, 1, -2]} scale={[10, 6, 1]} color="#D8C3A0" />
          </Environment>
          <ParadiseSculpture pointer={pointer} />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}
