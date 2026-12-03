import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, SkipForward, Zap, RotateCcw, Eye, EyeOff } from 'lucide-react';
import {
  ARENAS,
  Cubie,
  FaceId,
  LEGEND_ORDER,
  MODE_2_MOVES,
  MODE_3_MILESTONES,
  MoveNotation,
  applyMove,
  createMode1Cube,
  createMode2Cube,
  createMode3Cube,
  createMode4Cube,
  getHoverTooltipText,
  getRandomShockMoves,
} from './engine/cube';
import { ActiveMoveAnim, CameraTarget, KeynoteCube } from './components/KeynoteCube';

type KeynoteMode = 1 | 2 | 3 | 4;

interface QueuedStep {
  notation?: MoveNotation;
  durationMs?: number;
  pauseMs?: number;
  onStart?: () => void;
  onDone?: () => void;
}

const MODE_META: Record<KeynoteMode, { code: string; title: string; defaultPhrase: string }> = {
  1: {
    code: '01',
    title: 'Escenario Fáctico',
    defaultPhrase: 'La gobernanza no es el cubo, sino el método para procesarlo.',
  },
  2: {
    code: '02',
    title: 'Error de Silos',
    defaultPhrase: 'Resolver una sola cara fractura inevitablemente las cuatro arenas adyacentes.',
  },
  3: {
    code: '03',
    title: 'Método T y Conmutador',
    defaultPhrase: 'Anclar centros fijos y tolerar desorden controlado consolida el equilibrio global.',
  },
  4: {
    code: '04',
    title: 'Límites Reales',
    defaultPhrase: 'El territorio tiene asimetría, actores con veto y choques externos continuos.',
  },
};

const FRONT_CAM: [number, number, number] = [5.2, 3.6, 6.2];
const SILO_REVEAL_CAM: [number, number, number] = [6.9, 4.4, 2.6];
const REAR_FOG_CAM: [number, number, number] = [-5.8, 3.6, -5.4];
const FOG_FACES_4: FaceId[] = ['B', 'D', 'R'];

export const App: React.FC = () => {
  const [mode, setMode] = useState<KeynoteMode>(1);
  const [cubies, setCubies] = useState<Cubie[]>(() => createMode1Cube());
  const [hoveredCubie, setHoveredCubie] = useState<Cubie | null>(null);
  const [showLegend, setShowLegend] = useState<boolean>(true);
  const [phrase, setPhrase] = useState<string>(MODE_META[1].defaultPhrase);
  const [stageBadge, setStageBadge] = useState<{ text: string; tone: 'danger' | 'amber' | 'info' } | null>(null);

  // Visual flags
  const [highlightFalseRim, setHighlightFalseRim] = useState<boolean>(false);
  const [highlightDisorder, setHighlightDisorder] = useState<boolean>(false);
  const [fogActive, setFogActive] = useState<boolean>(false);
  const [vetoCubieId, setVetoCubieId] = useState<string | null>(null);

  // Playback & milestone tracking
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [milestoneIndex, setMilestoneIndex] = useState<number>(0);

  // Animation queue + session cancellation guard
  const sessionRef = useRef<number>(1);
  const animIdRef = useRef<number>(1);
  const camIdRef = useRef<number>(1);
  const pauseTimerRef = useRef<number | null>(null);

  const [queue, setQueue] = useState<QueuedStep[]>([]);
  const [activeMove, setActiveMove] = useState<ActiveMoveAnim | null>(null);
  const activeStepRef = useRef<QueuedStep | null>(null);
  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);

  const moveCamera = useCallback((position: [number, number, number]) => {
    setCameraTarget({ id: ++camIdRef.current, position });
  }, []);

  const clearTimersAndQueue = useCallback(() => {
    sessionRef.current += 1;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    activeStepRef.current = null;
    setActiveMove(null);
    setQueue([]);
    setIsPlaying(false);
  }, []);

  const initMode = useCallback(
    (targetMode: KeynoteMode, resetCamera = true) => {
      clearTimersAndQueue();
      setMode(targetMode);
      setMilestoneIndex(0);
      setPhrase(MODE_META[targetMode].defaultPhrase);
      setStageBadge(null);
      setHighlightFalseRim(false);
      setHighlightDisorder(false);
      setVetoCubieId(null);

      if (targetMode === 1) {
        setCubies(createMode1Cube());
        setFogActive(false);
      } else if (targetMode === 2) {
        setCubies(createMode2Cube());
        setFogActive(false);
      } else if (targetMode === 3) {
        setCubies(createMode3Cube());
        setFogActive(false);
      } else {
        setCubies(createMode4Cube());
        setFogActive(true);
        setPhrase('Asimetría: ningún actor observa simultáneamente las seis caras del territorio.');
      }

      if (resetCamera) {
        moveCamera(targetMode === 4 ? REAR_FOG_CAM : FRONT_CAM);
      }
    },
    [clearTimersAndQueue, moveCamera]
  );

  // Process queue sequentially
  useEffect(() => {
    if (activeMove || pauseTimerRef.current !== null) return;
    if (queue.length === 0) {
      setIsPlaying(false);
      return;
    }

    const [next, ...rest] = queue;
    setQueue(rest);
    const currentSession = sessionRef.current;

    if (next.onStart) next.onStart();

    if (next.notation) {
      activeStepRef.current = next;
      setActiveMove({
        id: ++animIdRef.current,
        session: currentSession,
        notation: next.notation,
        durationMs: next.durationMs ?? 340,
      });
    } else if (next.pauseMs) {
      pauseTimerRef.current = window.setTimeout(() => {
        pauseTimerRef.current = null;
        if (sessionRef.current !== currentSession) return;
        if (next.onDone) next.onDone();
        // trigger effect re-run safely
        setQueue((q) => [...q]);
      }, next.pauseMs);
    } else {
      if (next.onDone) next.onDone();
    }
  }, [activeMove, queue]);

  const handleMoveComplete = useCallback((completed: ActiveMoveAnim) => {
    if (completed.session !== sessionRef.current) return;
    const step = activeStepRef.current;
    activeStepRef.current = null;
    setCubies((prev) => applyMove(prev, completed.notation));
    setActiveMove(null);
    if (step?.onDone) step.onDone();
  }, []);

  const enqueueSteps = useCallback((steps: QueuedStep[]) => {
    setIsPlaying(true);
    setQueue((prev) => [...prev, ...steps]);
  }, []);

  /* --- Mode-specific scripted choreography --- */

  const runMode2Sequence = useCallback(() => {
    if (milestoneIndex >= 1) return;
    const steps: QueuedStep[] = MODE_2_MOVES.map((notation, idx) => ({
      notation,
      durationMs: 280,
      onStart:
        idx === 0
          ? () => {
              setPhrase('Maximizando únicamente la cara Económica sin alinear bordes laterales.');
              moveCamera(FRONT_CAM);
            }
          : undefined,
      onDone:
        idx === MODE_2_MOVES.length - 1
          ? () => {
              setMilestoneIndex(1);
              setHighlightFalseRim(true);
              setStageBadge({ text: 'Falso éxito sectorial', tone: 'danger' });
              setPhrase('La cara Azul luce uniforme, pero las cuatro caras vecinas quedaron fracturadas.');
              moveCamera(SILO_REVEAL_CAM);
            }
          : undefined,
    }));
    enqueueSteps(steps);
  }, [milestoneIndex, enqueueSteps, moveCamera]);

  const runMode3Milestone = useCallback(
    (targetIdx: number, continueAll = false) => {
      const indices = continueAll
        ? [targetIdx, targetIdx + 1, targetIdx + 2].filter((i) => i < MODE_3_MILESTONES.length)
        : [targetIdx].filter((i) => i < MODE_3_MILESTONES.length);

      if (indices.length === 0) return;

      const steps: QueuedStep[] = [];
      for (const idx of indices) {
        const m = MODE_3_MILESTONES[idx];
        m.moves.forEach((notation, movePos) => {
          steps.push({
            notation,
            durationMs: 360,
            onStart:
              movePos === 0
                ? () => {
                    if (idx === 0) {
                      setHighlightDisorder(false);
                      setStageBadge(null);
                      setPhrase('Anclaje en centros fijos: base en T coherente con sus vecinos.');
                    } else if (idx === 1) {
                      setHighlightDisorder(true);
                      setStageBadge({ text: 'Sacrificio transitorio', tone: 'amber' });
                      setPhrase('Conmutador en curso: desorden controlado para encajar una nueva reforma.');
                    } else {
                      setPhrase('Cierre del conmutador: la estructura global consolida el alineamiento.');
                    }
                  }
                : undefined,
            onDone:
              movePos === m.moves.length - 1
                ? () => {
                    setMilestoneIndex(idx + 1);
                    if (idx === 2) {
                      setHighlightDisorder(false);
                      setStageBadge({ text: 'Alineamiento sistémico', tone: 'info' });
                      setPhrase('Equilibrio integral alcanzado respetando los seis invariantes territoriales.');
                    }
                  }
                : undefined,
          });
        });

        // Dramatic visual pause at the midpoint of the commutator when playing continuously
        if (idx === 1 && continueAll) {
          steps.push({
            pauseMs: 1350,
            onStart: () => {
              setStageBadge({ text: 'Sacrificio transitorio', tone: 'amber' });
            },
          });
        }
      }

      enqueueSteps(steps);
    },
    [enqueueSteps]
  );

  const runMode4Milestone = useCallback(
    (targetIdx: number, continueAll = false) => {
      const indices = continueAll
        ? [targetIdx, targetIdx + 1, targetIdx + 2].filter((i) => i < 3)
        : [targetIdx].filter((i) => i < 3);

      if (indices.length === 0) return;

      const steps: QueuedStep[] = [];

      for (const idx of indices) {
        if (idx === 0) {
          // 1. Concertar -> lift fog
          steps.push({
            pauseMs: 420,
            onStart: () => {
              setFogActive(false);
              setStageBadge({ text: 'Concertación: visión compartida', tone: 'info' });
              setPhrase('La mesa de concertación despeja la asimetría y revela el sistema completo.');
              moveCamera(FRONT_CAM);
            },
            onDone: () => setMilestoneIndex(1),
          });
        } else if (idx === 1) {
          // 2. Veto -> attempt unilateral F, corner pulses crimson and counters with F'
          steps.push({
            notation: 'F',
            durationMs: 260,
            onStart: () => {
              setFogActive(false);
              setVetoCubieId('-1,1,1'); // Front-Left-Top corner (Económica-Social-Institucional)
              setStageBadge({ text: 'Veto multidimensional', tone: 'danger' });
              setPhrase('Giro unilateral bloqueado: un actor multidimensional devuelve un contragiro reactivo.');
            },
          });
          steps.push({
            pauseMs: 320,
          });
          steps.push({
            notation: "F'",
            durationMs: 280,
            onDone: () => {
              setMilestoneIndex(2);
              window.setTimeout(() => setVetoCubieId(null), 1100);
            },
          });
        } else if (idx === 2) {
          // 3. Choque externo -> 2 sudden unexpected turns
          steps.push({
            notation: 'R',
            durationMs: 240,
            onStart: () => {
              setVetoCubieId(null);
              setStageBadge({ text: 'Choque externo · Equilibrio dinámico', tone: 'amber' });
              setPhrase('Perturbación exógena: la gobernanza nunca termina, exige recalibración continua.');
            },
          });
          steps.push({
            notation: "B'",
            durationMs: 240,
            onDone: () => setMilestoneIndex(3),
          });
        }

        if (continueAll && idx < 2) {
          steps.push({ pauseMs: 1100 });
        }
      }

      enqueueSteps(steps);
    },
    [enqueueSteps, moveCamera]
  );

  /* --- Unified Basic Controls --- */

  const handlePlayPause = useCallback(() => {
    if (isPlaying || activeMove || queue.length > 0) {
      // Pause cleanly: finish nothing extra, clear pending queue
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }
      setQueue([]);
      setIsPlaying(false);
      return;
    }

    if (mode === 1) {
      moveCamera(SILO_REVEAL_CAM);
      return;
    }
    if (mode === 2) {
      if (milestoneIndex >= 1) {
        initMode(2, true);
        window.setTimeout(() => runMode2Sequence(), 80);
      } else {
        runMode2Sequence();
      }
      return;
    }
    if (mode === 3) {
      if (milestoneIndex >= 3) {
        initMode(3, true);
      } else {
        runMode3Milestone(milestoneIndex, true);
      }
      return;
    }
    if (mode === 4) {
      if (milestoneIndex >= 3) {
        initMode(4, true);
      } else {
        runMode4Milestone(milestoneIndex, true);
      }
    }
  }, [
    isPlaying,
    activeMove,
    queue.length,
    mode,
    milestoneIndex,
    moveCamera,
    initMode,
    runMode2Sequence,
    runMode3Milestone,
    runMode4Milestone,
  ]);

  const handleNextStep = useCallback(() => {
    if (activeMove || queue.length > 0) return;

    if (mode === 1) {
      moveCamera(SILO_REVEAL_CAM);
      return;
    }
    if (mode === 2) {
      runMode2Sequence();
      return;
    }
    if (mode === 3) {
      runMode3Milestone(milestoneIndex, false);
      return;
    }
    if (mode === 4) {
      runMode4Milestone(milestoneIndex, false);
    }
  }, [activeMove, queue.length, mode, milestoneIndex, moveCamera, runMode2Sequence, runMode3Milestone, runMode4Milestone]);

  const handleExternalShock = useCallback(() => {
    if (activeMove || queue.length > 0) return;
    const moves = getRandomShockMoves();
    setHighlightFalseRim(false);
    setHighlightDisorder(false);
    setStageBadge({ text: 'Choque externo imprevisto', tone: 'amber' });
    setPhrase('Dos giros súbitos alteran el equilibrio: el territorio exige recalibración continua.');
    enqueueSteps(moves.map((notation) => ({ notation, durationMs: 240 })));
  }, [activeMove, queue.length, enqueueSteps]);

  const handleReset = useCallback(() => {
    initMode(mode, true);
  }, [initMode, mode]);

  /* --- Silent Keyboard Shortcuts for Live Presenting --- */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') {
        initMode(1, true);
      } else if (e.key === '2') {
        initMode(2, true);
      } else if (e.key === '3') {
        initMode(3, true);
      } else if (e.key === '4') {
        initMode(4, true);
      } else if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextStep();
      } else if (e.key === 'c' || e.key === 'C') {
        handleExternalShock();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      } else if (e.key === 'l' || e.key === 'L') {
        setShowLegend((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [initMode, handlePlayPause, handleNextStep, handleExternalShock, handleReset]);

  const hoverText = useMemo(() => (hoveredCubie ? getHoverTooltipText(hoveredCubie) : null), [hoveredCubie]);

  const activeModeMeta = MODE_META[mode];
  const stepButtonLabel =
    mode === 4 && milestoneIndex === 0
      ? 'Concertar'
      : mode === 4 && milestoneIndex === 1
        ? 'Simular veto'
        : mode === 4 && milestoneIndex === 2
          ? 'Siguiente: Choque'
          : 'Siguiente paso';

  return (
    <div className="viewport-root">
      <div className="stage-16-9">
        <div className="studio-halo" aria-hidden="true" />

        {/* Center 3D Stage (~75% visual focus) */}
        <main className="cube-canvas-area">
          <KeynoteCube
            cubies={cubies}
            activeMove={activeMove}
            onMoveComplete={handleMoveComplete}
            onHoverCubie={setHoveredCubie}
            highlightFalseRim={highlightFalseRim}
            highlightDisorder={highlightDisorder}
            foggedFaces={fogActive ? FOG_FACES_4 : []}
            vetoCubieId={vetoCubieId}
            cameraTarget={cameraTarget}
          />
        </main>

        {/* Top-Left Micro-Header */}
        <header className="micro-header">
          <div className="mode-kicker">
            <span className="kicker-num">{activeModeMeta.code}</span>
            <h1 className="mode-heading">{activeModeMeta.title}</h1>
          </div>
          <p className="synthesis-line">{phrase}</p>
        </header>

        {/* Contextual Floating Stage Badge (only during key beats) */}
        {stageBadge && (
          <div className={`stage-badge tone-${stageBadge.tone}`} role="status">
            <span className="badge-dot" />
            <span>{stageBadge.text}</span>
          </div>
        )}

        {/* Subtle 1-Line Hover Tooltip */}
        {hoverText && (
          <div className="hover-tooltip" role="status">
            {hoverText}
          </div>
        )}

        {/* Bottom-Left Compact Toggleable Legend */}
        <div className="legend-corner">
          <button
            type="button"
            className="legend-toggle-btn"
            onClick={() => setShowLegend((v) => !v)}
            title="Mostrar u ocultar leyenda (L)"
          >
            {showLegend ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>Arenas</span>
          </button>

          {showLegend && (
            <div className="legend-strip">
              {LEGEND_ORDER.map((face) => {
                const arena = ARENAS[face];
                return (
                  <span key={face} className="legend-item">
                    <span className="legend-dot" style={{ backgroundColor: arena.hex }} />
                    <span>{arena.label}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Floating Minimal Vertical Glassmorphism Rail */}
        <aside className="control-rail" aria-label="Controles de presentación">
          {/* Block 1: The 4 Numbered Modes */}
          <div className="rail-modes">
            {([1, 2, 3, 4] as KeynoteMode[]).map((m) => {
              const meta = MODE_META[m];
              return (
                <button
                  key={m}
                  type="button"
                  className={`rail-mode-btn ${mode === m ? 'is-active' : ''}`}
                  onClick={() => initMode(m, true)}
                >
                  <span className="rail-num">{meta.code}</span>
                  <span className="rail-label">{meta.title}</span>
                </button>
              );
            })}
          </div>

          <div className="rail-divider" />

          {/* Block 2: 4 Basic Iconic Controls */}
          <div className="rail-controls">
            <button
              type="button"
              className={`rail-action-btn ${isPlaying ? 'is-running' : ''}`}
              onClick={handlePlayPause}
              title="Reproducir / Pausar (Espacio)"
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
              <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
            </button>

            <button
              type="button"
              className="rail-action-btn"
              onClick={handleNextStep}
              disabled={Boolean(activeMove) || queue.length > 0}
              title="Siguiente paso (→)"
            >
              <SkipForward size={16} />
              <span>{stepButtonLabel}</span>
            </button>

            <button
              type="button"
              className="rail-action-btn"
              onClick={handleExternalShock}
              disabled={Boolean(activeMove) || queue.length > 0}
              title="Choque externo (C)"
            >
              <Zap size={16} />
              <span>Choque externo</span>
            </button>

            <button
              type="button"
              className="rail-action-btn"
              onClick={handleReset}
              title="Reiniciar cubo y cámara (R)"
            >
              <RotateCcw size={16} />
              <span>Reiniciar</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default App;
