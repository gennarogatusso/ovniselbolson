import { useMemo } from "react";

export type DebugScenarioId =
  | "road-start"
  | "road-climb"
  | "signal-encounter"
  | "signal-aim"
  | "road-escape"
  | "camp-arrival"
  | "camp-parked"
  | "camp-exploration"
  | "tent-assembly"
  | "camp-resting"
  | "meteor-cinematic"
  | "meteor-impact"
  | "impact-zone"
  | "injured-alien"
  | "injured-alien-crawl"
  | "saucer-exterior"
  | "portal-entry"
  | "portal-room"
  | "portal-jumpscare"
  | "forest-grey"
  | "forest-awakening"
  | "corpse-discovery"
  | "binoculars"
  | "triangular-ufo"
  | "sniper-sequence"
  | "radio-incoming"
  | "radio-conversation"
  | "cabin-entrance"
  | "cabin-interior"
  | "cabin-note"
  | "abduction"
  | "abduction-cinematic"
  | "abduction-beam"
  | "abduction-lift"
  | "abduction-departure"
  | "basement-panel"
  | "basement-corridor"
  | "basement-ladder"
  | "basement-generator";

export type DebugStatus = { kind: "idle" | "success" | "error" | "info"; message: string };

export const DEBUG_SCENARIOS: Array<{ id: DebugScenarioId; group: string; label: string; description: string }> = [
  { id: "road-start", group: "CAPÍTULO 1 · PRÓLOGO", label: "Inicio / conducción Ruta 40", description: "Comienza el tramo de conducción original." },
  { id: "road-climb", group: "CAPÍTULO 1 · PRÓLOGO", label: "Subida de la Ruta 40", description: "Fase de ascenso antes del encuentro." },
  { id: "signal-encounter", group: "CAPÍTULO 1 · PRÓLOGO", label: "Encuentro en la ruta", description: "NPC en la carretera." },
  { id: "signal-aim", group: "CAPÍTULO 1 · PRÓLOGO", label: "Amenaza / apuntado", description: "Estado de apuntado del encuentro." },
  { id: "road-escape", group: "CAPÍTULO 1 · PRÓLOGO", label: "Escape en vehículo", description: "Secuencia de huida y persecución." },
  { id: "camp-arrival", group: "CAPÍTULO 1 · CAMPING", label: "Llegada al camping", description: "Recorrido de llegada con el vehículo." },
  { id: "camp-parked", group: "CAPÍTULO 1 · CAMPING", label: "Vehículo estacionado", description: "Punto de salida del vehículo." },
  { id: "camp-exploration", group: "CAPÍTULO 1 · CAMPING", label: "Exploración / preparación", description: "Camping a pie, con interacción inicial del baúl." },
  { id: "tent-assembly", group: "CAPÍTULO 1 · CAMPING", label: "Armado de la carpa", description: "Animación original de armado en un claro válido del camping." },
  { id: "camp-resting", group: "CAPÍTULO 1 · CAMPING", label: "Descanso junto al fuego", description: "Estado real de descanso con carpa, caja, fuego y silla colocados en el mapa." },
  { id: "meteor-cinematic", group: "CAPÍTULO 1 · CAMPING", label: "Cinemática del meteorito", description: "Secuencia original desde su comienzo." },
  { id: "meteor-impact", group: "CAPÍTULO 1 · CAMPING", label: "Impacto del meteorito", description: "Salto al instante del impacto dentro de la cinemática original." },
  { id: "impact-zone", group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Zona del impacto", description: "Bosque posterior al impacto, antes del despertar." },
  { id: "injured-alien", group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Alien herido / reposo", description: "Punto de observación fuera de la distancia de activación de la secuencia." },
  { id: "injured-alien-crawl", group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Alien herido / iniciar desplazamiento", description: "Aparece dentro del rango real para disparar el Weak_Crawl y la secuencia original." },
  { id: "saucer-exterior", group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Nave estrellada / exterior", description: "Vista exterior y acceso al casco." },
  { id: "portal-entry", group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Transición del portal", description: "Fundido de entrada al espacio interior." },
  { id: "portal-room", group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Sala blanca / Greys", description: "Interior dimensional existente con mesa y dos Greys." },
  { id: "portal-jumpscare", group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Jumpscare del portal", description: "Dispara el estado real de jumpscare cuando el modelo esté listo." },
  { id: "forest-grey", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "Encuentro Grey en el bosque", description: "Cinemática del Grey junto al árbol reservado." },
  { id: "forest-awakening", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "Despertar en el bosque", description: "Secuencia de despertar del protagonista." },
  { id: "corpse-discovery", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "Cadáver / descubrimiento", description: "Punto seguro junto al cadáver y su equipo." },
  { id: "binoculars", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "Binoculares / recogida", description: "Posición real junto a los binoculares." },
  { id: "triangular-ufo", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "OVNI triangular", description: "Observación con binoculares y recorrido del objeto." },
  { id: "sniper-sequence", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "Francotirador / disparo", description: "Secuencia del alien y francotirador en la cruz." },
  { id: "radio-incoming", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "Radio entrante", description: "Prompt real para activar la radio con Q." },
  { id: "radio-conversation", group: "CAPÍTULO 3 · BOSQUE Y CADÁVER", label: "Conversación por radio", description: "Reproduce la conversación desde su estado de diálogo." },
  { id: "cabin-entrance", group: "CAPÍTULO 4 · LA CABAÑA", label: "Búsqueda / entrada a la cabaña", description: "Exterior de la cabaña con objetivo de búsqueda." },
  { id: "cabin-interior", group: "CAPÍTULO 4 · LA CABAÑA", label: "Interior / fotografías", description: "Interior real con fotografías inspeccionables." },
  { id: "cabin-note", group: "CAPÍTULO 4 · LA CABAÑA", label: "Nota / código 33", description: "Posición frente a la nota original." },
  { id: "abduction", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Inicio / caminata hacia la cruz", description: "Después del corte de luz, el protagonista camina hacia la cruz." },
  { id: "abduction-cinematic", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Cinemática OVNI / inicio", description: "Primer instante de la cinemática original sobre la cruz." },
  { id: "abduction-beam", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Haz de luz activo", description: "Acceso directo al encendido del haz de luz." },
  { id: "abduction-lift", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Levantamiento del francotirador", description: "Acceso a la fase de elevación y rotación." },
  { id: "abduction-departure", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Desaparición del OVNI", description: "Acceso a la fase final de aceleración y salida hacia la derecha." },
  { id: "basement-panel", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Acceso al bunker / código 33", description: "Panel de acceso real con validación del código." },
  { id: "basement-corridor", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Pasillo descendente", description: "Tramo medio del corredor blanco subterráneo." },
  { id: "basement-ladder", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Escalera de mano / descenso", description: "Boca superior de la escalera; prueba de bajar con S y volver con W." },
  { id: "basement-generator", group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Instalación / generador", description: "Inicio de la sala profunda, oscura, con el generador distante apagado." },
];

export const DEBUG_PENDING_ITEMS = [
  { group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Interior independiente de la nave", reason: "No existe como escena separada; el portal dimensional está dentro del casco." },
  { group: "CAPÍTULO 2 · ZONA DEL IMPACTO", label: "Alien herido · estados Dying / Dead aislados", reason: "El overlay 3D inicia Idle/Crawl por proximidad y avanza por sus propios eventos; no expone un setter para saltar directamente a Dying o Dead." },
  { group: "CAPÍTULO 5 · ABDUCCIÓN Y BUNKER", label: "Despertar posterior a la abducción", reason: "No hay una escena posterior independiente en el flujo actual." },
];

type Props = {
  open: boolean;
  selectedScenarioId: DebugScenarioId;
  currentScenarioLabel: string;
  status: DebugStatus;
  onSelect: (id: DebugScenarioId) => void;
  onTeleport: () => void;
  onRestartScene: () => void;
  onRestartRun: () => void;
  onClose: () => void;
};

export function PatagoniaDebugPanel(props: Props) {
  const groups = useMemo(() => Array.from(new Set(DEBUG_SCENARIOS.map((item) => item.group))), []);
  if (!props.open) return null;

  return (
    <div
      className="fixed inset-0 z-[500] flex items-start justify-end bg-black/35 p-2 backdrop-blur-[2px] sm:p-4"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      <aside
        role="dialog"
        aria-label="PATAGONIA UNKNOWN Debug Mode"
        aria-modal="false"
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-[430px] flex-col overflow-hidden border border-red-400/35 bg-[#080d13]/[.98] text-white shadow-[0_20px_80px_rgba(0,0,0,.78)] sm:max-h-[calc(100dvh-2rem)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#111923] px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[.24em] text-red-300">
              <span className="h-2 w-2 shrink-0 rounded-full bg-red-500 shadow-[0_0_12px_rgba(248,70,70,.9)]" />
              DEBUG ACTIVO
            </div>
            <h2 className="mt-1 text-sm font-black tracking-[.08em] text-white">PATAGONIA UNKNOWN</h2>
            <p className="font-mono text-[10px] tracking-[.16em] text-white/45">DEVELOPER SCENE CONTROL</p>
          </div>
          <button type="button" onClick={props.onClose} className="border border-white/15 px-3 py-2 font-mono text-[10px] font-bold tracking-[.12em] text-white/75 transition hover:border-red-300/60 hover:text-white">
            CERRAR
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          <div className="border border-white/10 bg-white/[.035] p-3">
            <p className="font-mono text-[9px] tracking-[.18em] text-white/40">ESCENARIO ACTUAL</p>
            <p className="mt-1 text-sm font-semibold text-white">{props.currentScenarioLabel}</p>
          </div>

          <label className="block">
            <span className="mb-2 block font-mono text-[10px] font-bold tracking-[.17em] text-white/65">ESCENARIO DE PRUEBA</span>
            <select
              value={props.selectedScenarioId}
              onChange={(event) => props.onSelect(event.target.value as DebugScenarioId)}
              className="w-full border border-white/15 bg-[#111923] px-3 py-3 font-mono text-xs text-white outline-none transition focus:border-red-300/70"
            >
              {groups.map((group) => (
                <optgroup key={group} label={group}>
                  {DEBUG_SCENARIOS.filter((item) => item.group === group).map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </optgroup>
              ))}
              {DEBUG_PENDING_ITEMS.map((item, index) => (
                <option key={`pending-${index}`} value={`pending-${index}`} disabled>
                  {item.label} · PENDIENTE
                </option>
              ))}
            </select>
            <span className="mt-2 block text-[11px] leading-relaxed text-white/45">
              {DEBUG_SCENARIOS.find((item) => item.id === props.selectedScenarioId)?.description}
            </span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={props.onTeleport} className="col-span-2 border border-red-300/45 bg-red-950/55 px-4 py-3.5 font-mono text-xs font-black tracking-[.2em] text-red-100 transition hover:border-red-200 hover:bg-red-900/65">
              TELETRANSPORTAR
            </button>
            <button type="button" onClick={props.onRestartScene} className="border border-white/15 bg-white/[.06] px-3 py-3 font-mono text-[10px] font-bold tracking-[.09em] text-white/85 transition hover:border-white/35 hover:bg-white/10">
              REINICIAR ESCENARIO
            </button>
            <button type="button" onClick={props.onRestartRun} className="border border-white/15 bg-white/[.06] px-3 py-3 font-mono text-[10px] font-bold tracking-[.09em] text-white/85 transition hover:border-white/35 hover:bg-white/10">
              REINICIAR PARTIDA
            </button>
          </div>

          <div className="border border-white/10 bg-[#101821] p-3" role="status" aria-live="polite">
            <p className="font-mono text-[9px] tracking-[.18em] text-white/40">ESTADO DE LA OPERACIÓN</p>
            <p className={`mt-1 text-xs leading-relaxed ${props.status.kind === "error" ? "text-red-300" : props.status.kind === "success" ? "text-emerald-300" : props.status.kind === "info" ? "text-amber-200" : "text-white/70"}`}>
              {props.status.message}
            </p>
          </div>

          <section className="border-t border-white/10 pt-3">
            <h3 className="font-mono text-[10px] font-bold tracking-[.18em] text-white/70">CONTENIDO IDENTIFICADO COMO PENDIENTE</h3>
            <div className="mt-2 space-y-2">
              {DEBUG_PENDING_ITEMS.map((item, index) => (
                <div key={index} className="border-l border-amber-400/40 pl-3">
                  <p className="text-[11px] font-semibold text-amber-100/80">{item.label}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-white/40">{item.reason}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <footer className="border-t border-white/10 px-4 py-2.5 font-mono text-[9px] tracking-[.12em] text-white/35">
          F2 · ABRIR / CERRAR PANEL
        </footer>
      </aside>
    </div>
  );
}
