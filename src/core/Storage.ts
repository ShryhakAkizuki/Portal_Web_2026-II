/**
 * Persistencia local con manejo seguro de errores: si `localStorage` no está
 * disponible (modo privado, SSR, tests sin DOM) o falla, se degrada a memoria
 * sin lanzar. Guarda el progreso de niveles y los ajustes del jugador.
 */

export interface Settings {
  sensitivity: number; // multiplicador de sensibilidad del ratón (1 = base)
  fov: number; // grados
  volume: number; // 0..1 (ganancia maestra)
}

export const DEFAULT_SETTINGS: Settings = { sensitivity: 1, fov: 75, volume: 0.9 };

const KEY_PROGRESS = 'portal.progress.maxLevel';
const KEY_SETTINGS = 'portal.settings';

function safeGet(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* almacenamiento no disponible: se ignora */
  }
}

/** Índice (0-based) del nivel más alto desbloqueado. Por defecto 0. */
export function loadMaxLevel(): number {
  const raw = safeGet(KEY_PROGRESS);
  const n = raw === null ? 0 : Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Desbloquea hasta `index` (nunca retrocede). */
export function unlockLevel(index: number): void {
  const current = loadMaxLevel();
  if (index > current) {
    safeSet(KEY_PROGRESS, String(index));
  }
}

export function loadSettings(): Settings {
  const raw = safeGet(KEY_SETTINGS);
  if (raw === null) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      sensitivity: clampNum(parsed.sensitivity, 0.2, 3, DEFAULT_SETTINGS.sensitivity),
      fov: clampNum(parsed.fov, 60, 110, DEFAULT_SETTINGS.fov),
      volume: clampNum(parsed.volume, 0, 1, DEFAULT_SETTINGS.volume),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  safeSet(KEY_SETTINGS, JSON.stringify(s));
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}
