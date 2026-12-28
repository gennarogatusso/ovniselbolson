import { useEffect, useRef, useState } from "react";
import {
  THIRD_OPTION_DIFFICULTIES,
  THIRD_OPTION_LEVELS,
  createDefaultThirdOptionSave,
  loadThirdOptionSave,
  saveThirdOptionSave,
  unlockNextLevel,
  type ThirdOptionDifficulty,
  type ThirdOptionSave,
} from "./third-option-worlds";
import {
  createThirdOptionEngine,
  type ThirdOptionHud,
  type ThirdOptionPhase,
} from "./third-option-engine";

const INITIAL_HUD: ThirdOptionHud = {
  level: null, health: 100, maxHealth: 100, relics: 0, relicGoal: 3,
  bossHealth: 0, bossMaxHealth: 0, enemyName: "", objective: "", hint: "", caption: "", effectsReduced: false,
};
const WORLD_LABELS = {
  factory: "ACTO I · LA FÁBRICA",
  pord: "ACTO II · PORD",
  trian: "ACTO III · TRIAN",
  verdant: "ACTO IV · EL PORTAL VERDE",
} as const;
const RELIC_LABELS = { factory: "SELLOS", pord: "NÚCLEOS", trian: "ENGRANAJES", verdant: "SEMILLAS" } as const;
function percent(value: number, max: number) {
  return max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
}

export function ThirdOptionGame() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ReturnType<typeof createThirdOptionEngine> | null>(null);
  const [phase, setPhase] = useState<ThirdOptionPhase>("title");
  const [hud, setHud] = useState<ThirdOptionHud>(INITIAL_HUD);
  const [save, setSave] = useState<ThirdOptionSave>(() => loadThirdOptionSave());
  const [locked, setLocked] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const engine = createThirdOptionEngine(host, {
      onPhase: setPhase,
      onHud: setHud,
      onLevelComplete: (level, health) => {
        setSave((current) => {
          const next = unlockNextLevel(current, level.id, health);
          saveThirdOptionSave(next);
          return next;
        });
      },
      onGameComplete: () => setPhase("gameComplete"),
      onLocked: setLocked,
    });
    engine.setSound(save.sound);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  const updateSave = (next: ThirdOptionSave) => {
    setSave(next);
    saveThirdOptionSave(next);
  };
  const playIntro = () => engineRef.current?.playIntro();
  const startSelectedLevel = () => engineRef.current?.startLevel(save.selectedLevel, save.difficulty, save.reducedEffects);
  const startLevelById = (id: string) => {
    if (!save.unlocked.includes(id)) return;
    updateSave({ ...save, selectedLevel: id });
  };
  const changeDifficulty = (difficulty: ThirdOptionDifficulty) => updateSave({ ...save, difficulty });
  const toggleSound = () => {
    const next = { ...save, sound: !save.sound };
    updateSave(next);
    engineRef.current?.setSound(next.sound);
  };
  const toggleReducedEffects = () => updateSave({ ...save, reducedEffects: !save.reducedEffects });
  const toggleFullscreen = () => {
    const host = hostRef.current?.parentElement;
    if (!host) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else host.requestFullscreen?.().catch(() => undefined);
  };
  const continueToNext = () => engineRef.current?.startLevel(save.selectedLevel, save.difficulty, save.reducedEffects);
  const retryLevel = () => engineRef.current?.startLevel(hud.level?.id ?? save.selectedLevel, save.difficulty, save.reducedEffects);
  const resetSave = () => updateSave(createDefaultThirdOptionSave());

  const unlockedCount = save.unlocked.length;
  const completedCount = save.completed.length;
  const selectedLevel = THIRD_OPTION_LEVELS.find((level) => level.id === save.selectedLevel) ?? THIRD_OPTION_LEVELS[0]!;
  const selectedIndex = THIRD_OPTION_LEVELS.findIndex((level) => level.id === save.selectedLevel);

  return (
    <main className="relative isolate min-h-[calc(100svh-5rem)] overflow-hidden bg-[#05070c] text-white">
      <div className="absolute inset-0" ref={hostRef} />
      <div className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_50%_48%,transparent_22%,rgba(2,4,10,.44)_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-44 bg-gradient-to-b from-black/65 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-48 bg-gradient-to-t from-black/75 to-transparent" />

      <div className="pointer-events-none absolute left-5 top-5 z-20 flex items-center gap-3 sm:left-8 sm:top-7">
        <span className="h-8 w-px bg-violet-300/90 shadow-[0_0_16px_rgba(196,166,255,.65)]" />
        <div>
          <p className="font-mono text-[9px] tracking-[0.3em] text-violet-100/80">THIRD OPTION FILE · 04 WORLDS</p>
          <p className="mt-1 font-mono text-[9px] tracking-[0.21em] text-white/45">DOCE NIVELES · CUATRO DIFICULTADES</p>
        </div>
      </div>

      <div className="absolute right-4 top-4 z-30 flex items-center gap-2 sm:right-8 sm:top-7">
        <button type="button" onClick={toggleSound} className="grid h-10 w-10 place-items-center border border-white/20 bg-black/55 font-mono text-sm text-white/80 backdrop-blur transition hover:border-violet-200 hover:text-white" aria-label={save.sound ? "Silenciar sonido" : "Activar sonido"}>
          {save.sound ? "♫" : "×"}
        </button>
        <button type="button" onClick={toggleFullscreen} className="grid h-10 w-10 place-items-center border border-white/20 bg-black/55 font-mono text-lg text-white/80 backdrop-blur transition hover:border-violet-200 hover:text-white" aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}>⛶</button>
      </div>

      {phase === "title" && (
        <section className="absolute inset-0 z-10 flex flex-col items-start justify-center px-7 pb-8 pt-24 sm:px-14 md:px-20">
          <p className="mb-5 font-mono text-[9px] tracking-[0.38em] text-violet-200/80">NO TODO ES BLANCO O NEGRO</p>
          <h1 className="max-w-5xl font-serif text-6xl font-light leading-[0.84] tracking-[-0.06em] text-white drop-shadow-[0_8px_42px_rgba(0,0,0,.72)] sm:text-7xl md:text-8xl lg:text-[8.7rem]">
            THE THIRD<br /><span className="text-violet-200">OPTION.</span>
          </h1>
          <p className="mt-7 max-w-xl text-sm leading-7 text-white/72 sm:text-base">
            Cuatro mundos. Doce niveles. Criaturas que no deberían existir. Y una teoría que empieza con una vaca.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <button type="button" onClick={playIntro} className="group pointer-events-auto inline-flex min-h-14 items-center gap-5 border border-violet-100/75 bg-violet-100 px-7 py-4 font-mono text-xs font-bold tracking-[0.25em] text-[#15101f] shadow-[0_0_42px_rgba(166,130,255,.24)] transition hover:-translate-y-1 hover:bg-white hover:shadow-[0_0_60px_rgba(166,130,255,.4)]">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#211934] text-violet-100">▶</span>
              NUEVA PARTIDA <span className="text-lg transition-transform group-hover:translate-x-1">→</span>
            </button>
            {completedCount > 0 && (
              <button type="button" onClick={continueToNext} className="pointer-events-auto min-h-14 border border-white/30 bg-black/40 px-6 py-4 font-mono text-xs font-bold tracking-[0.2em] text-white backdrop-blur transition hover:border-violet-200 hover:bg-violet-200/10">
                CONTINUAR · {completedCount}/12
              </button>
            )}
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[9px] tracking-[0.19em] text-white/40">
            <span>PROGRESO {unlockedCount}/12 NIVELES</span><span>JUEGO HECHO POR LA GANZA</span>
          </div>
        </section>
      )}

      {phase === "cinematic" && (
        <section className="absolute inset-0 z-10 flex items-end justify-center px-5 pb-16 text-center sm:pb-20">
          <div className="max-w-4xl">
            <p className="font-mono text-[9px] tracking-[0.4em] text-violet-200/65">PRÓLOGO · UNA TERCERA POSIBILIDAD</p>
            <p className="mt-4 font-serif text-2xl font-light tracking-wide text-white drop-shadow-[0_4px_25px_rgba(0,0,0,.9)] sm:text-4xl md:text-5xl">{hud.caption}</p>
            <p className="mt-4 font-mono text-[8px] tracking-[0.2em] text-white/38">LA HISTORIA COMIENZA DONDE TERMINA LA LÓGICA</p>
          </div>
        </section>
      )}

      {phase === "briefing" && (
        <section className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto px-4 pb-8 pt-24 sm:px-8 sm:pt-28">
          <div className="my-auto w-full max-w-6xl border border-violet-100/20 bg-[#090b15]/88 p-5 shadow-[0_28px_100px_rgba(0,0,0,.62)] backdrop-blur-xl sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="font-mono text-[9px] tracking-[0.35em] text-violet-200/70">SELECCIÓN DE EXPERIENCIA</p>
                <h2 className="mt-2 font-serif text-3xl font-light tracking-wide text-white sm:text-5xl">Elegí cómo querés entrar.</h2>
              </div>
              <p className="font-mono text-[10px] tracking-[0.15em] text-white/45">{completedCount} / 12 COMPLETADOS · {unlockedCount} DESBLOQUEADOS</p>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[0.9fr_1.4fr]">
              <div>
                <p className="font-mono text-[9px] tracking-[0.25em] text-white/55">DIFICULTAD</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(Object.keys(THIRD_OPTION_DIFFICULTIES) as ThirdOptionDifficulty[]).map((difficulty) => {
                    const item = THIRD_OPTION_DIFFICULTIES[difficulty];
                    const selected = save.difficulty === difficulty;
                    const classes = selected
                      ? "min-h-[88px] border border-violet-200 bg-violet-200/12 p-3 text-left shadow-[0_0_28px_rgba(168,139,255,.1)]"
                      : "min-h-[88px] border border-white/12 bg-white/[0.025] p-3 text-left transition hover:border-white/35";
                    return (
                      <button key={difficulty} type="button" onClick={() => changeDifficulty(difficulty)} className={classes}>
                        <span className={selected ? "font-mono text-[10px] font-bold tracking-[0.18em] text-violet-100" : "font-mono text-[10px] font-bold tracking-[0.18em] text-white/65"}>{item.label}</span>
                        <span className="mt-2 block text-[11px] leading-4 text-white/48">{item.description}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
                  <label className="flex cursor-pointer items-start gap-3 text-sm text-white/75">
                    <input type="checkbox" checked={save.reducedEffects} onChange={toggleReducedEffects} className="mt-1 accent-violet-300" />
                    <span><strong className="font-mono text-[10px] tracking-[0.12em]">REDUCIR EFECTOS VISUALES</strong><span className="mt-1 block text-xs leading-5 text-white/45">Menos partículas y movimiento de cámara. Sin destellos rápidos de pantalla completa.</span></span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-3 text-sm text-white/75">
                    <input type="checkbox" checked={save.sound} onChange={toggleSound} className="mt-1 accent-violet-300" />
                    <span><strong className="font-mono text-[10px] tracking-[0.12em]">AUDIO Y VOCES</strong><span className="mt-1 block text-xs leading-5 text-white/45">Ambiente procedural, efectos y voz del navegador cuando exista una voz compatible.</span></span>
                  </label>
                </div>

                <div className="mt-6 border border-violet-200/20 bg-violet-200/[0.04] p-4">
                  <p className="font-mono text-[9px] tracking-[0.25em] text-violet-100/65">NIVEL SELECCIONADO</p>
                  <h3 className="mt-2 font-serif text-2xl font-light text-white">{selectedLevel.title}</h3>
                  <p className="mt-1 text-xs leading-5 text-white/55">{selectedLevel.briefing}</p>
                  <p className="mt-3 text-[10px] leading-4 text-violet-100/70">{selectedLevel.objective}</p>
                </div>

                <button type="button" onClick={startSelectedLevel} className="mt-5 flex min-h-14 w-full items-center justify-center gap-3 border border-violet-100/75 bg-violet-100 px-5 py-4 font-mono text-xs font-bold tracking-[0.22em] text-[#171022] shadow-[0_8px_34px_rgba(156,122,255,.2)] transition hover:-translate-y-0.5 hover:bg-white">
                  ENTRAR AL NIVEL <span className="text-lg">→</span>
                </button>
                <button type="button" onClick={() => setPhase("title")} className="mt-3 w-full py-2 font-mono text-[9px] tracking-[0.22em] text-white/45 transition hover:text-white">VOLVER AL MENÚ PRINCIPAL</button>
              </div>

              <div>
                <p className="font-mono text-[9px] tracking-[0.25em] text-white/55">CAMPAÑA · 4 MUNDOS / 12 NIVELES</p>
                <div className="mt-3 max-h-[min(55vh,620px)] space-y-4 overflow-y-auto pr-1">
                  {(["factory", "pord", "trian", "verdant"] as const).map((world) => (
                    <div key={world} className="border border-white/10 bg-black/20 p-3">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <p className="font-mono text-[9px] tracking-[0.22em] text-violet-100/80">{WORLD_LABELS[world]}</p>
                        <span className="font-mono text-[9px] text-white/35">{THIRD_OPTION_LEVELS.filter((level) => level.world === world && save.completed.includes(level.id)).length}/3</span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {THIRD_OPTION_LEVELS.filter((level) => level.world === world).map((level) => {
                          const unlocked = save.unlocked.includes(level.id);
                          const completed = save.completed.includes(level.id);
                          const selected = save.selectedLevel === level.id;
                          const classes = selected
                            ? "min-h-[105px] border border-violet-200 bg-violet-200/12 p-3 text-left"
                            : unlocked
                              ? "min-h-[105px] border border-white/12 bg-white/[0.025] p-3 text-left transition hover:border-white/35"
                              : "min-h-[105px] cursor-not-allowed border border-white/[0.06] bg-black/25 p-3 text-left opacity-45";
                          return (
                            <button key={level.id} type="button" disabled={!unlocked} onClick={() => startLevelById(level.id)} className={classes}>
                              <span className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[8px] tracking-[0.15em] text-white/38">0{level.index}</span>
                                <span className={completed ? "font-mono text-[8px] tracking-[0.12em] text-emerald-200" : unlocked ? "font-mono text-[8px] tracking-[0.12em] text-violet-100/70" : "font-mono text-[8px] tracking-[0.12em] text-white/35"}>{completed ? "COMPLETADO" : unlocked ? "DISPONIBLE" : "BLOQUEADO"}</span>
                              </span>
                              <span className="mt-3 block font-serif text-base leading-5 text-white/90">{level.title}</span>
                              <span className="mt-1 block text-[10px] leading-4 text-white/42">{level.subtitle}</span>
                              {level.boss && <span className="mt-2 inline-block border border-red-200/25 px-2 py-1 font-mono text-[7px] tracking-[0.16em] text-red-100/75">JEFE FINAL</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <span className="font-mono text-[8px] tracking-[0.16em] text-white/35">LOS NIVELES SE DESBLOQUEAN EN ORDEN</span>
                  <button type="button" onClick={resetSave} className="font-mono text-[8px] tracking-[0.15em] text-white/35 underline decoration-white/20 underline-offset-4 hover:text-white/70">REINICIAR PROGRESO</button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {phase === "playing" && (
        <section className="pointer-events-none absolute inset-0 z-10">
          <div className="absolute left-5 top-24 max-w-[min(64vw,480px)] border-l border-violet-200/75 bg-black/42 py-2 pl-4 pr-5 backdrop-blur-sm sm:left-8 sm:top-28">
            <p className="font-mono text-[8px] tracking-[0.26em] text-violet-100/62">{hud.level?.chapter ?? "CAMPAÑA"}</p>
            <p className="mt-1 font-mono text-[10px] tracking-[0.13em] text-white/92 sm:text-xs">{hud.level?.title}</p>
            <p className="mt-1 font-mono text-[8px] tracking-[0.14em] text-white/45">{hud.level?.subtitle}</p>
            <p className="mt-2 max-w-[min(60vw,420px)] text-[10px] leading-4 text-violet-100/68">{hud.objective}</p>
          </div>

          <div className="absolute right-5 top-24 w-44 border border-white/12 bg-black/45 p-3 backdrop-blur-sm sm:right-8 sm:top-28 sm:w-56">
            <div className="flex items-center justify-between gap-3 font-mono text-[8px] tracking-[0.14em] text-white/60">
              <span>INTEGRIDAD</span><span>{Math.ceil(hud.health)} / {Math.ceil(hud.maxHealth)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden bg-white/15">
              <div className="h-full bg-gradient-to-r from-red-400 to-amber-200 transition-[width] duration-200" style={{ width: String(percent(hud.health, hud.maxHealth)) + "%" }} />
            </div>
            <div className="mt-4 flex items-center justify-between font-mono text-[8px] tracking-[0.12em] text-white/60">
              <span>{hud.level ? RELIC_LABELS[hud.level.world] : "OBJETOS"}</span><span>{hud.relics} / {hud.relicGoal}</span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {Array.from({ length: hud.relicGoal }, (_, i) => (
                <span key={i} className={i < hud.relics ? "h-1.5 flex-1 bg-violet-200 shadow-[0_0_9px_rgba(196,166,255,.7)]" : "h-1.5 flex-1 bg-white/15"} />
              ))}
            </div>
            {hud.bossMaxHealth > 0 && (
              <div className="mt-4 border-t border-white/10 pt-3">
                <div className="flex justify-between gap-2 font-mono text-[8px] tracking-[0.1em] text-red-100/80"><span>{hud.enemyName}</span><span>{Math.ceil(hud.bossHealth)}/{hud.bossMaxHealth}</span></div>
                <div className="mt-2 h-1.5 overflow-hidden bg-red-950/70"><div className="h-full bg-red-400 transition-[width] duration-150" style={{ width: String(percent(hud.bossHealth, hud.bossMaxHealth)) + "%" }} /></div>
              </div>
            )}
            <div className="mt-3 flex justify-between font-mono text-[7px] tracking-[0.12em] text-white/35">
              <span>{THIRD_OPTION_DIFFICULTIES[save.difficulty].label}</span><span>Q · IMPULSO</span>
            </div>
          </div>

          <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 shadow-[0_0_8px_rgba(255,255,255,.55)]" />
          <div className="absolute inset-x-0 bottom-16 px-5 text-center sm:bottom-20">
            <p className="mx-auto max-w-3xl font-serif text-xl leading-relaxed text-white drop-shadow-[0_3px_18px_rgba(0,0,0,.98)] sm:text-2xl">{hud.caption}</p>
            <p className="mt-4 font-mono text-[8px] tracking-[0.19em] text-white/65 sm:text-[9px]">{hud.hint}</p>
          </div>
          <div className="absolute bottom-4 left-1/2 hidden -translate-x-1/2 items-center gap-2 font-mono text-[8px] tracking-[0.12em] text-white/45 sm:flex">
            <span className="border border-white/20 bg-black/40 px-2 py-1">W A S D</span><span>MOVER</span>
            <span className="border border-white/20 bg-black/40 px-2 py-1">SHIFT</span><span>CORRER</span>
            <span className="border border-white/20 bg-black/40 px-2 py-1">E</span><span>USAR</span>
            <span className="border border-white/20 bg-black/40 px-2 py-1">Q</span><span>IMPULSO</span>
            <span className="border border-white/20 bg-black/40 px-2 py-1">F</span><span>LINTERNA</span>
          </div>
          {!locked && <div className="absolute bottom-14 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[8px] tracking-[0.14em] text-white/45">HACÉ CLIC EN LA ESCENA PARA ACTIVAR LA CÁMARA</div>}
        </section>
      )}

      {phase === "levelComplete" && (
        <section className="absolute inset-0 z-20 flex items-center justify-center bg-[#070712]/60 px-5 text-center backdrop-blur-md">
          <div className="w-full max-w-2xl border border-violet-100/25 bg-[#0a0b17]/92 p-7 shadow-[0_28px_100px_rgba(0,0,0,.7)] sm:p-10">
            <p className="font-mono text-[9px] tracking-[0.35em] text-emerald-200/70">NIVEL COMPLETADO · PROGRESO GUARDADO</p>
            <h2 className="mt-4 font-serif text-4xl font-light tracking-[-0.035em] text-white sm:text-6xl">{hud.level?.title}</h2>
            <p className="mt-4 font-serif text-xl font-light text-violet-100/85">{hud.level?.subtitle}</p>
            <p className="mt-6 text-sm leading-6 text-white/58">Los sellos fueron recuperados y el portal aceptó tu presencia. El siguiente nivel ya está habilitado.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={continueToNext} className="min-h-14 border border-violet-100 bg-violet-100 px-7 py-4 font-mono text-xs font-bold tracking-[0.22em] text-[#171022] transition hover:bg-white">SIGUIENTE NIVEL →</button>
              <button type="button" onClick={() => setPhase("briefing")} className="min-h-14 border border-white/25 bg-white/[0.04] px-6 py-4 font-mono text-[9px] tracking-[0.18em] text-white/75 transition hover:border-white/55">SELECCIÓN DE NIVELES</button>
            </div>
          </div>
        </section>
      )}

      {phase === "defeated" && (
        <section className="absolute inset-0 z-20 flex items-center justify-center bg-[#09060b]/75 px-5 text-center backdrop-blur-md">
          <div className="w-full max-w-xl border border-red-200/25 bg-[#100a11]/95 p-8 shadow-[0_28px_100px_rgba(0,0,0,.72)]">
            <p className="font-mono text-[9px] tracking-[0.35em] text-red-200/75">SEÑAL PERDIDA</p>
            <h2 className="mt-4 font-serif text-5xl font-light text-white sm:text-7xl">TE ENCONTRARON.</h2>
            <p className="mt-5 text-sm leading-6 text-white/55">El progreso de los niveles anteriores sigue guardado. Podés volver a intentarlo con la misma dificultad o cambiarla en el menú.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={retryLevel} className="min-h-14 border border-red-100 bg-red-100 px-7 py-4 font-mono text-xs font-bold tracking-[0.2em] text-[#1c1016] transition hover:bg-white">REINTENTAR</button>
              <button type="button" onClick={() => setPhase("briefing")} className="min-h-14 border border-white/25 px-6 py-4 font-mono text-[9px] tracking-[0.18em] text-white/75 hover:border-white/60">CAMBIAR DIFICULTAD</button>
            </div>
          </div>
        </section>
      )}

      {phase === "gameComplete" && (
        <section className="absolute inset-0 z-20 flex items-center justify-center bg-[#07150e]/75 px-5 text-center backdrop-blur-md">
          <div className="w-full max-w-3xl border border-emerald-100/25 bg-[#08150f]/95 p-8 shadow-[0_28px_120px_rgba(0,0,0,.72)] sm:p-12">
            <p className="font-mono text-[9px] tracking-[0.4em] text-emerald-200/75">EXPEDIENTE COMPLETO · 12/12</p>
            <h2 className="mt-5 font-serif text-5xl font-light leading-[0.92] tracking-[-0.04em] text-white sm:text-7xl">EL UNIVERSO<br /><span className="text-emerald-200">NO ES BINARIO.</span></h2>
            <p className="mx-auto mt-7 max-w-xl text-sm leading-7 text-white/65">Atravesaste la fábrica, Pord, Trian y el Portal Verde. Las cuatro dimensiones reconocen una tercera posibilidad. Pero algo quedó mirando desde el otro lado.</p>
            <p className="mt-6 font-mono text-[9px] tracking-[0.22em] text-emerald-100/65">JUEGO HECHO POR LA GANZA</p>
            <button type="button" onClick={() => setPhase("briefing")} className="mt-8 min-h-14 border border-emerald-100 bg-emerald-100 px-7 py-4 font-mono text-xs font-bold tracking-[0.22em] text-[#0b1a10] transition hover:bg-white">VOLVER A EXPLORAR</button>
          </div>
        </section>
      )}

      <div className="pointer-events-none absolute bottom-3 right-5 z-20 font-mono text-[8px] tracking-[0.18em] text-white/35 sm:bottom-5 sm:right-8">JUEGO HECHO POR LA GANZA</div>
    </main>
  );
}
