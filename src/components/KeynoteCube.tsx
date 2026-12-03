import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { ARENAS, ArenaColor, Cubie, FaceId, MOVE_DEFS, MoveNotation, isCubieAligned } from '../engine/cube';

export interface ActiveMoveAnim {
  id: number;
  session: number;
  notation: MoveNotation;
  durationMs: number;
}

export interface CameraTarget {
  id: number;
  position: [number, number, number];
}

interface KeynoteCubeProps {
  cubies: Cubie[];
  activeMove: ActiveMoveAnim | null;
  onMoveComplete: (anim: ActiveMoveAnim) => void;
  onHoverCubie: (cubie: Cubie | null) => void;
  highlightFalseRim?: boolean;
  highlightDisorder?: boolean;
  foggedFaces?: FaceId[];
  vetoCubieId?: string | null;
  cameraTarget: CameraTarget | null;
}

const COLOR_HEX: Record<ArenaColor, string> = {
  white: ARENAS.U.hex,
  yellow: ARENAS.D.hex,
  blue: ARENAS.F.hex,
  green: ARENAS.B.hex,
  orange: ARENAS.L.hex,
  red: ARENAS.R.hex,
};

const STICKER_OFFSET = 0.47;
const STICKER_SIZE = 0.8;
const STICKER_THICKNESS = 0.036;
const CUBIE_GAP = 1.045;

const STICKER_TRANSFORMS: Record<FaceId, { pos: [number, number, number]; rot: [number, number, number] }> = {
  U: { pos: [0, STICKER_OFFSET, 0], rot: [-Math.PI / 2, 0, 0] },
  D: { pos: [0, -STICKER_OFFSET, 0], rot: [Math.PI / 2, 0, 0] },
  F: { pos: [0, 0, STICKER_OFFSET], rot: [0, 0, 0] },
  B: { pos: [0, 0, -STICKER_OFFSET], rot: [0, Math.PI, 0] },
  R: { pos: [STICKER_OFFSET, 0, 0], rot: [0, Math.PI / 2, 0] },
  L: { pos: [-STICKER_OFFSET, 0, 0], rot: [0, -Math.PI / 2, 0] },
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

interface CubieMeshProps {
  cubie: Cubie;
  isFalseRim: boolean;
  isDisordered: boolean;
  isVeto: boolean;
  fogSet: Set<FaceId>;
  onHover: (cubie: Cubie | null) => void;
}

const CubieMesh: React.FC<CubieMeshProps> = React.memo(
  ({ cubie, isFalseRim, isDisordered, isVeto, fogSet, onHover }) => {
    const [x, y, z] = cubie.pos;
    const bodyEmissive = isVeto
      ? '#EF4444'
      : isFalseRim
        ? '#DC2626'
        : isDisordered
          ? '#F59E0B'
          : '#000000';
    const bodyEmissiveIntensity = isVeto ? 0.95 : isFalseRim ? 0.55 : isDisordered ? 0.35 : 0;

    return (
      <group
        position={[x * CUBIE_GAP, y * CUBIE_GAP, z * CUBIE_GAP]}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHover(cubie);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
          onHover(null);
        }}
      >
        <RoundedBox args={[0.94, 0.94, 0.94]} radius={0.085} smoothness={4} castShadow receiveShadow>
          <meshStandardMaterial
            color={isVeto ? '#450A0A' : '#111622'}
            roughness={0.35}
            metalness={0.22}
            emissive={bodyEmissive}
            emissiveIntensity={bodyEmissiveIntensity}
          />
        </RoundedBox>

        {(Object.entries(cubie.stickers) as [FaceId, ArenaColor][]).map(([face, color]) => {
          const t = STICKER_TRANSFORMS[face];
          const isFogged = fogSet.has(face);
          const hex = isFogged ? '#1E293B' : COLOR_HEX[color];
          return (
            <group key={face} position={t.pos} rotation={t.rot}>
              <RoundedBox args={[STICKER_SIZE, STICKER_SIZE, STICKER_THICKNESS]} radius={0.055} smoothness={2}>
                <meshStandardMaterial
                  color={hex}
                  roughness={isFogged ? 0.85 : 0.22}
                  metalness={isFogged ? 0.05 : 0.08}
                  transparent={isFogged}
                  opacity={isFogged ? 0.58 : 1}
                  emissive={isVeto ? '#EF4444' : isFalseRim && face !== 'F' ? '#EF4444' : '#000000'}
                  emissiveIntensity={isVeto ? 0.45 : isFalseRim && face !== 'F' ? 0.28 : 0}
                />
              </RoundedBox>
            </group>
          );
        })}
      </group>
    );
  }
);

const CameraRig: React.FC<{ cameraTarget: CameraTarget | null }> = ({ cameraTarget }) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const targetVecRef = useRef<THREE.Vector3 | null>(null);
  const lastTargetIdRef = useRef<number>(0);

  useEffect(() => {
    if (cameraTarget && cameraTarget.id !== lastTargetIdRef.current) {
      lastTargetIdRef.current = cameraTarget.id;
      targetVecRef.current = new THREE.Vector3(...cameraTarget.position);
    }
  }, [cameraTarget]);

  useFrame((_, delta) => {
    if (!targetVecRef.current) return;
    const step = Math.min(1, delta * 3.8);
    camera.position.lerp(targetVecRef.current, step);
    camera.lookAt(0, 0, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(targetVecRef.current) < 0.04) {
      camera.position.copy(targetVecRef.current);
      targetVecRef.current = null;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableDamping
      dampingFactor={0.07}
      minDistance={5.6}
      maxDistance={12}
      onStart={() => {
        // Yield immediately to user drag
        targetVecRef.current = null;
      }}
    />
  );
};

const CubeStage: React.FC<Omit<KeynoteCubeProps, 'cameraTarget'>> = ({
  cubies,
  activeMove,
  onMoveComplete,
  onHoverCubie,
  highlightFalseRim = false,
  highlightDisorder = false,
  foggedFaces = [],
  vetoCubieId = null,
}) => {
  const floatRef = useRef<THREE.Group>(null);
  const pivotRef = useRef<THREE.Group>(null);
  const progressRef = useRef(0);
  const completedIdRef = useRef<number | null>(null);

  const fogSet = useMemo(() => new Set<FaceId>(foggedFaces), [foggedFaces]);
  const moveDef = activeMove ? MOVE_DEFS[activeMove.notation] : null;
  const axisIndex: 0 | 1 | 2 | null = moveDef
    ? moveDef.axis === 'x'
      ? 0
      : moveDef.axis === 'y'
        ? 1
        : 2
    : null;

  // Reset pivot immediately whenever activeMove changes or is cancelled
  useEffect(() => {
    progressRef.current = 0;
    if (pivotRef.current) {
      pivotRef.current.rotation.set(0, 0, 0);
    }
  }, [activeMove?.id]);

  const { movingCubies, staticCubies } = useMemo(() => {
    if (!moveDef || axisIndex === null) {
      return { movingCubies: [] as Cubie[], staticCubies: cubies };
    }
    const moving: Cubie[] = [];
    const rest: Cubie[] = [];
    for (const c of cubies) {
      if (c.pos[axisIndex] === moveDef.layer) moving.push(c);
      else rest.push(c);
    }
    return { movingCubies: moving, staticCubies: rest };
  }, [cubies, moveDef, axisIndex]);

  useFrame((state, delta) => {
    // Organic subtle idle levitation
    if (floatRef.current) {
      floatRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.15) * 0.08;
    }

    if (!activeMove || !moveDef || !pivotRef.current) {
      return;
    }
    if (completedIdRef.current === activeMove.id) {
      return;
    }

    const durationSec = Math.max(0.14, activeMove.durationMs / 1000);
    progressRef.current = Math.min(1, progressRef.current + delta / durationSec);
    const eased = easeInOutCubic(progressRef.current);
    const angle = moveDef.angle * eased;

    pivotRef.current.rotation.set(
      moveDef.axis === 'x' ? angle : 0,
      moveDef.axis === 'y' ? angle : 0,
      moveDef.axis === 'z' ? angle : 0
    );

    if (progressRef.current >= 1) {
      completedIdRef.current = activeMove.id;
      pivotRef.current.rotation.set(0, 0, 0);
      progressRef.current = 0;
      onMoveComplete(activeMove);
    }
  });

  const renderCubie = (c: Cubie) => {
    const isFalseRim =
      highlightFalseRim && c.type !== 'center' && c.pos[2] === 1 && !isCubieAligned(c);
    const isDisordered = highlightDisorder && c.type !== 'center' && !isCubieAligned(c);

    return (
      <CubieMesh
        key={c.id}
        cubie={c}
        isFalseRim={isFalseRim}
        isDisordered={isDisordered}
        isVeto={vetoCubieId === c.id}
        fogSet={fogSet}
        onHover={onHoverCubie}
      />
    );
  };

  return (
    <group ref={floatRef}>
      <group>{staticCubies.map(renderCubie)}</group>
      <group ref={pivotRef}>{movingCubies.map(renderCubie)}</group>
    </group>
  );
};

export const KeynoteCube: React.FC<KeynoteCubeProps> = (props) => {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [5.2, 3.6, 6.2], fov: 35 }}
      gl={{ alpha: true, antialias: true }}
      style={{ width: '100%', height: '100%' }}
    >
      <ambientLight intensity={0.52} />
      <directionalLight position={[6, 9, 8]} intensity={1.35} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-7, -3, -6]} intensity={0.48} color="#93C5FD" />
      <pointLight position={[0, 4, 6]} intensity={0.35} color="#FFFFFF" />
      <Environment preset="city" environmentIntensity={0.32} />

      <CubeStage
        cubies={props.cubies}
        activeMove={props.activeMove}
        onMoveComplete={props.onMoveComplete}
        onHoverCubie={props.onHoverCubie}
        highlightFalseRim={props.highlightFalseRim}
        highlightDisorder={props.highlightDisorder}
        foggedFaces={props.foggedFaces}
        vetoCubieId={props.vetoCubieId}
      />

      <ContactShadows position={[0, -2.55, 0]} opacity={0.42} scale={9} blur={2.8} far={5} color="#000000" />
      <CameraRig cameraTarget={props.cameraTarget} />
    </Canvas>
  );
};
