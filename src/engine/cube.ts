export type FaceId = 'U' | 'D' | 'F' | 'B' | 'L' | 'R';
export type ArenaColor = 'white' | 'yellow' | 'blue' | 'green' | 'orange' | 'red';
export type Vec3 = [number, number, number];
export type Axis = 'x' | 'y' | 'z';
export type PieceType = 'center' | 'edge' | 'corner';

export type MoveNotation =
  | 'U'
  | "U'"
  | 'D'
  | "D'"
  | 'F'
  | "F'"
  | 'B'
  | "B'"
  | 'L'
  | "L'"
  | 'R'
  | "R'";

export interface ArenaInfo {
  face: FaceId;
  color: ArenaColor;
  label: string;
  hex: string;
}

export const ARENAS: Record<FaceId, ArenaInfo> = {
  U: { face: 'U', color: 'white', label: 'Institucional', hex: '#F4F5F7' },
  F: { face: 'F', color: 'blue', label: 'Económica', hex: '#2563EB' },
  L: { face: 'L', color: 'orange', label: 'Social', hex: '#F97316' },
  B: { face: 'B', color: 'green', label: 'Ambiental', hex: '#10B981' },
  R: { face: 'R', color: 'red', label: 'Espacial', hex: '#EF4444' },
  D: { face: 'D', color: 'yellow', label: 'Fiscal', hex: '#FACC15' },
};

export const LEGEND_ORDER: FaceId[] = ['U', 'F', 'L', 'B', 'R', 'D'];

export const COLOR_TO_FACE: Record<ArenaColor, FaceId> = {
  white: 'U',
  yellow: 'D',
  blue: 'F',
  green: 'B',
  orange: 'L',
  red: 'R',
};

export interface Cubie {
  id: string;
  type: PieceType;
  homePos: Vec3;
  homeFaces: FaceId[];
  pos: Vec3;
  stickers: Partial<Record<FaceId, ArenaColor>>;
}

export interface MoveDef {
  notation: MoveNotation;
  axis: Axis;
  layer: -1 | 1;
  angle: number;
}

const HALF_PI = Math.PI / 2;

export const MOVE_DEFS: Record<MoveNotation, MoveDef> = {
  U: { notation: 'U', axis: 'y', layer: 1, angle: -HALF_PI },
  "U'": { notation: "U'", axis: 'y', layer: 1, angle: HALF_PI },
  D: { notation: 'D', axis: 'y', layer: -1, angle: HALF_PI },
  "D'": { notation: "D'", axis: 'y', layer: -1, angle: -HALF_PI },
  F: { notation: 'F', axis: 'z', layer: 1, angle: -HALF_PI },
  "F'": { notation: "F'", axis: 'z', layer: 1, angle: HALF_PI },
  B: { notation: 'B', axis: 'z', layer: -1, angle: HALF_PI },
  "B'": { notation: "B'", axis: 'z', layer: -1, angle: -HALF_PI },
  L: { notation: 'L', axis: 'x', layer: -1, angle: HALF_PI },
  "L'": { notation: "L'", axis: 'x', layer: -1, angle: -HALF_PI },
  R: { notation: 'R', axis: 'x', layer: 1, angle: -HALF_PI },
  "R'": { notation: "R'", axis: 'x', layer: 1, angle: HALF_PI },
};

const FACE_NORMALS: Record<FaceId, Vec3> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
  L: [-1, 0, 0],
  R: [1, 0, 0],
};

function normalToFace([x, y, z]: Vec3): FaceId {
  if (y === 1) return 'U';
  if (y === -1) return 'D';
  if (z === 1) return 'F';
  if (z === -1) return 'B';
  if (x === -1) return 'L';
  return 'R';
}

function rotateVec90([x, y, z]: Vec3, axis: Axis, angle: number): Vec3 {
  const s = angle > 0 ? 1 : -1;
  if (axis === 'x') return [x, -z * s, y * s];
  if (axis === 'y') return [z * s, y, -x * s];
  return [-y * s, x * s, z];
}

export function createSolvedCube(): Cubie[] {
  const cubies: Cubie[] = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        const stickers: Partial<Record<FaceId, ArenaColor>> = {};
        const homeFaces: FaceId[] = [];
        if (y === 1) {
          stickers.U = 'white';
          homeFaces.push('U');
        }
        if (y === -1) {
          stickers.D = 'yellow';
          homeFaces.push('D');
        }
        if (z === 1) {
          stickers.F = 'blue';
          homeFaces.push('F');
        }
        if (z === -1) {
          stickers.B = 'green';
          homeFaces.push('B');
        }
        if (x === -1) {
          stickers.L = 'orange';
          homeFaces.push('L');
        }
        if (x === 1) {
          stickers.R = 'red';
          homeFaces.push('R');
        }
        const type: PieceType =
          homeFaces.length === 1 ? 'center' : homeFaces.length === 2 ? 'edge' : 'corner';
        cubies.push({
          id: `${x},${y},${z}`,
          type,
          homePos: [x, y, z],
          homeFaces,
          pos: [x, y, z],
          stickers,
        });
      }
    }
  }
  return cubies;
}

export function applyMove(cubies: Cubie[], notation: MoveNotation): Cubie[] {
  const def = MOVE_DEFS[notation];
  const axisIndex = def.axis === 'x' ? 0 : def.axis === 'y' ? 1 : 2;
  return cubies.map((c) => {
    if (c.pos[axisIndex] !== def.layer) return c;
    const nextPos = rotateVec90(c.pos, def.axis, def.angle);
    const nextStickers: Partial<Record<FaceId, ArenaColor>> = {};
    for (const [f, col] of Object.entries(c.stickers) as [FaceId, ArenaColor][]) {
      nextStickers[normalToFace(rotateVec90(FACE_NORMALS[f], def.axis, def.angle))] = col;
    }
    return { ...c, pos: nextPos, stickers: nextStickers };
  });
}

export function applyMoves(cubies: Cubie[], moves: MoveNotation[]): Cubie[] {
  return moves.reduce((acc, m) => applyMove(acc, m), cubies);
}

export function invertMove(m: MoveNotation): MoveNotation {
  return m.endsWith("'") ? (m.slice(0, 1) as MoveNotation) : (`${m}'` as MoveNotation);
}

export function invertSequence(moves: MoveNotation[]): MoveNotation[] {
  return [...moves].reverse().map(invertMove);
}

export function isCubieAligned(cubie: Cubie): boolean {
  for (const [f, col] of Object.entries(cubie.stickers) as [FaceId, ArenaColor][]) {
    if (COLOR_TO_FACE[col] !== f) return false;
  }
  return true;
}

export function getHoverTooltipText(cubie: Cubie): string {
  if (cubie.type === 'center') {
    const arena = ARENAS[cubie.homeFaces[0]].label;
    return `Centro fijo: Invariante territorial [${arena}]`;
  }
  if (cubie.type === 'edge') {
    return 'Arista (2 caras): Actor/política bisagra';
  }
  return 'Esquina (3 caras): Actor multidimensional';
}

/* Presets for the 4 Keynote Modes */

export function createMode1Cube(): Cubie[] {
  return applyMoves(createSolvedCube(), ['R', 'U', "F'", 'D', "L'", 'B', 'U', "R'"]);
}

export const MODE_2_MOVES: MoveNotation[] = ['R', 'U', "R'", "L'", 'F'];

export function createMode2Cube(): Cubie[] {
  // Ends with Front (Blue) 9/9 uniform while all 4 adjacent rims are misaligned
  const falseSuccess = applyMoves(createSolvedCube(), ['F', 'B']);
  return applyMoves(falseSuccess, invertSequence(MODE_2_MOVES));
}

export const MODE_3_MILESTONES: {
  id: number;
  label: string;
  moves: MoveNotation[];
}[] = [
  { id: 1, label: 'Anclaje en centros fijos', moves: ["F'", "L'", 'U'] },
  { id: 2, label: 'Desorden controlado (Conmutador)', moves: ['R', 'U', "R'", 'D'] },
  { id: 3, label: 'Alineamiento sistémico', moves: ['R', "U'", "R'", "D'"] },
];

export function createMode3Cube(): Cubie[] {
  const allMoves = MODE_3_MILESTONES.flatMap((m) => m.moves);
  return applyMoves(createSolvedCube(), invertSequence(allMoves));
}

export function createMode4Cube(): Cubie[] {
  return createSolvedCube();
}

export function getRandomShockMoves(): MoveNotation[] {
  const pool: MoveNotation[] = ['U', "U'", 'D', "D'", 'F', "F'", 'B', "B'", 'L', "L'", 'R', "R'"];
  const first = pool[Math.floor(Math.random() * pool.length)];
  const secondPool = pool.filter((m) => m[0] !== first[0]);
  const second = secondPool[Math.floor(Math.random() * secondPool.length)];
  return [first, second];
}
