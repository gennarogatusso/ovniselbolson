export type ThirdOptionDifficulty = "easy" | "normal" | "hard" | "nightmare";
export type ThirdOptionWorld = "factory" | "pord" | "trian" | "verdant";

export type ThirdOptionLevel = {
  id: string;
  world: ThirdOptionWorld;
  index: number;
  chapter: string;
  title: string;
  subtitle: string;
  briefing: string;
  objective: string;
  relics: number;
  boss: boolean;
  secret: string;
};

export const THIRD_OPTION_DIFFICULTIES: Record<ThirdOptionDifficulty, {
  label: string;
  description: string;
  enemySpeed: number;
  enemyHealth: number;
  enemyDamage: number;
  detection: number;
  pulseDamage: number;
  playerHealth: number;
}> = {
  easy: {
    label: "FÁCIL",
    description: "Más margen para explorar. Las criaturas tardan en detectarte.",
    enemySpeed: 0.72,
    enemyHealth: 0.72,
    enemyDamage: 7,
    detection: 0.72,
    pulseDamage: 2.1,
    playerHealth: 130,
  },
  normal: {
    label: "NORMAL",
    description: "La experiencia prevista: exploración, tensión y enfrentamientos.",
    enemySpeed: 1,
    enemyHealth: 1,
    enemyDamage: 12,
    detection: 1,
    pulseDamage: 1.55,
    playerHealth: 100,
  },
  hard: {
    label: "DIFÍCIL",
    description: "Te detectan antes, te persiguen más rápido y resisten más.",
    enemySpeed: 1.24,
    enemyHealth: 1.45,
    enemyDamage: 19,
    detection: 1.42,
    pulseDamage: 1.2,
    playerHealth: 90,
  },
  nightmare: {
    label: "PESADILLA",
    description: "Cacerías agresivas, encuentros impredecibles y recursos escasos.",
    enemySpeed: 1.55,
    enemyHealth: 2.05,
    enemyDamage: 27,
    detection: 1.9,
    pulseDamage: 0.92,
    playerHealth: 80,
  },
};

export const THIRD_OPTION_LEVELS: ThirdOptionLevel[] = [
  {
    id: "factory-01",
    world: "factory",
    index: 1,
    chapter: "ACTO I · LA FÁBRICA",
    title: "La línea de producción",
    subtitle: "Dos salidas. Ninguna pregunta.",
    briefing: "Encontrá los tres sellos del matadero y descubrí por qué una vaca dejó de obedecer.",
    objective: "Recuperá los tres sellos de producción y alcanzá la compuerta violeta.",
    relics: 3,
    boss: false,
    secret: "Detrás de la sala de desposte hay una nota escrita desde adentro de una pared.",
  },
  {
    id: "factory-02",
    world: "factory",
    index: 2,
    chapter: "ACTO I · LA FÁBRICA",
    title: "El corral que respira",
    subtitle: "La madera tiene pulso.",
    briefing: "La fábrica desemboca en un corral que cambia de forma. Seguí las marcas de pezuñas que aparecen al revés.",
    objective: "Activá los tres mojones rituales y sobreviví al guardián del corral.",
    relics: 3,
    boss: false,
    secret: "Una campana sin badajo suena cuando dejás de mirarla.",
  },
  {
    id: "factory-03",
    world: "factory",
    index: 3,
    chapter: "ACTO I · LA FÁBRICA",
    title: "La catedral del hambre",
    subtitle: "La tercera salida estaba viva.",
    briefing: "En el corazón de la fábrica espera la Vaca Profana. No es un animal: es la idea de obedecer convertida en carne.",
    objective: "Destruí los tres sellos del altar y derrotá a la Vaca Profana.",
    relics: 3,
    boss: true,
    secret: "La inscripción bajo el altar no está escrita en ningún idioma humano.",
  },
  {
    id: "pord-01",
    world: "pord",
    index: 1,
    chapter: "ACTO II · PORD",
    title: "La cámara cero",
    subtitle: "El termómetro tiene miedo.",
    briefing: "Entrá al complejo térmico y encontrá los registros de la primera medición imposible.",
    objective: "Reuní tres núcleos térmicos y abrí la cámara de Pord.",
    relics: 3,
    boss: false,
    secret: "En el vidrio empañado aparece tu reflejo con unos segundos de retraso.",
  },
  {
    id: "pord-02",
    world: "pord",
    index: 2,
    chapter: "ACTO II · PORD",
    title: "El horno blanco",
    subtitle: "El fuego cae hacia arriba.",
    briefing: "Cruzá el horno invertido. El frío y el calor se alternan, pero hay una tercera fuerza que no cambia.",
    objective: "Estabilizá las tres válvulas y encontrá el ascensor de cristal.",
    relics: 3,
    boss: false,
    secret: "Una sala de descanso conserva una taza tibia desde hace cuarenta años.",
  },
  {
    id: "pord-03",
    world: "pord",
    index: 3,
    chapter: "ACTO II · PORD",
    title: "El núcleo PORD",
    subtitle: "No existe una escala para esto.",
    briefing: "El laboratorio intentó contener Pord. Algo aprendió a respirar dentro del reactor.",
    objective: "Rompé los tres condensadores y destruí al Corazón Isotérmico.",
    relics: 3,
    boss: true,
    secret: "El registro final está firmado por alguien que todavía no nació.",
  },
  {
    id: "trian-01",
    world: "trian",
    index: 1,
    chapter: "ACTO III · TRIAN",
    title: "El calendario roto",
    subtitle: "El amanecer no llega dos veces.",
    briefing: "El observatorio perdió la cuenta del tiempo. Recuperá las piezas del calendario celeste.",
    objective: "Encontrá tres engranajes de luz y alineá el observatorio.",
    relics: 3,
    boss: false,
    secret: "Hay una sombra que marca una hora que no existe.",
  },
  {
    id: "trian-02",
    world: "trian",
    index: 2,
    chapter: "ACTO III · TRIAN",
    title: "La hora vacía",
    subtitle: "Doce horas que no terminan.",
    briefing: "Una escalera suspendida conecta recuerdos que todavía no ocurrieron. No sigas todas las campanadas.",
    objective: "Activá tres relojes suspendidos y escapá del Devorador de Minutos.",
    relics: 3,
    boss: false,
    secret: "El reloj más pequeño tiene grabada la fecha de hoy, pero al revés.",
  },
  {
    id: "trian-03",
    world: "trian",
    index: 3,
    chapter: "ACTO III · TRIAN",
    title: "El eclipse de TRIAN",
    subtitle: "El día, la noche y lo que viene después.",
    briefing: "El mecanismo central va a reiniciar el tiempo. La tercera etapa no quiere ser interrumpida.",
    objective: "Despertá los tres anillos y vencé al Astrónomo Ciego.",
    relics: 3,
    boss: true,
    secret: "En el reverso del sol hay una puerta con tu nombre.",
  },
  {
    id: "verdant-01",
    world: "verdant",
    index: 1,
    chapter: "ACTO IV · EL PORTAL VERDE",
    title: "El bosque invertido",
    subtitle: "Las raíces buscan el cielo.",
    briefing: "Atravesá el portal verde. El bosque parece hermoso, pero sus árboles crecen hacia donde estás parado.",
    objective: "Encontrá tres semillas lumínicas y abrí el sendero de raíces.",
    relics: 3,
    boss: false,
    secret: "Una flor repite tu último paso cuando ya estás lejos.",
  },
  {
    id: "verdant-02",
    world: "verdant",
    index: 2,
    chapter: "ACTO IV · EL PORTAL VERDE",
    title: "La catedral de raíces",
    subtitle: "El jardín aprendió a rezar.",
    briefing: "Las raíces se unieron formando una catedral viva. Algo camina entre sus columnas.",
    objective: "Purificá tres corazones vegetales y escapá del Guardarraíz.",
    relics: 3,
    boss: false,
    secret: "Una estatua vegetal tiene las mismas huellas que tus zapatos.",
  },
  {
    id: "verdant-03",
    world: "verdant",
    index: 3,
    chapter: "ACTO IV · EL PORTAL VERDE",
    title: "La boca del jardín",
    subtitle: "La naturaleza también elige.",
    briefing: "El mundo verde intenta cerrarse sobre sí mismo. En el centro espera su jardinero.",
    objective: "Desactivá las tres esporas mayores y derrotá al Jardinero Inmemorial.",
    relics: 3,
    boss: true,
    secret: "La última semilla no quiere ser recogida. Quiere que la plantes.",
  },
];

export type ThirdOptionSave = {
  version: 2;
  difficulty: ThirdOptionDifficulty;
  completed: string[];
  unlocked: string[];
  selectedLevel: string;
  reducedEffects: boolean;
  sound: boolean;
  bestHealth: number;
};

export const THIRD_OPTION_SAVE_KEY = "the-third-option-save-v2";

export function createDefaultThirdOptionSave(): ThirdOptionSave {
  return {
    version: 2,
    difficulty: "normal",
    completed: [],
    unlocked: ["factory-01"],
    selectedLevel: "factory-01",
    reducedEffects: false,
    sound: true,
    bestHealth: 100,
  };
}

export function loadThirdOptionSave(): ThirdOptionSave {
  const fallback = createDefaultThirdOptionSave();
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(THIRD_OPTION_SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ThirdOptionSave>;
    if (parsed.version !== 2) return fallback;
    const unlocked = Array.isArray(parsed.unlocked) ? parsed.unlocked.filter((id): id is string => THIRD_OPTION_LEVELS.some((level) => level.id === id)) : fallback.unlocked;
    const completed = Array.isArray(parsed.completed) ? parsed.completed.filter((id): id is string => THIRD_OPTION_LEVELS.some((level) => level.id === id)) : [];
    const difficulty = parsed.difficulty && parsed.difficulty in THIRD_OPTION_DIFFICULTIES ? parsed.difficulty : "normal";
    const selected = THIRD_OPTION_LEVELS.some((level) => level.id === parsed.selectedLevel && unlocked.includes(level.id))
      ? parsed.selectedLevel!
      : unlocked[unlocked.length - 1] ?? "factory-01";
    return {
      ...fallback,
      difficulty,
      completed,
      unlocked: unlocked.length ? unlocked : ["factory-01"],
      selectedLevel: selected,
      reducedEffects: Boolean(parsed.reducedEffects),
      sound: parsed.sound !== false,
      bestHealth: typeof parsed.bestHealth === "number" ? Math.max(0, Math.min(150, parsed.bestHealth)) : 100,
    };
  } catch {
    return fallback;
  }
}

export function saveThirdOptionSave(save: ThirdOptionSave) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THIRD_OPTION_SAVE_KEY, JSON.stringify(save));
  } catch {
    // El progreso en memoria sigue funcionando aunque el navegador no permita almacenamiento.
  }
}

export function unlockNextLevel(save: ThirdOptionSave, completedId: string, remainingHealth: number): ThirdOptionSave {
  const completed = new Set(save.completed);
  completed.add(completedId);
  const index = THIRD_OPTION_LEVELS.findIndex((level) => level.id === completedId);
  const next = THIRD_OPTION_LEVELS[index + 1];
  const unlocked = new Set(save.unlocked);
  if (next) unlocked.add(next.id);
  return {
    ...save,
    completed: [...completed],
    unlocked: [...unlocked],
    selectedLevel: next?.id ?? completedId,
    bestHealth: Math.max(save.bestHealth, remainingHealth),
  };
}
