import { createStarterSquad, DEFAULT_LOADOUT, PARTS_CATALOG } from './data/catalog';
import { GameSettings, MechLoadout, SaveData } from './types';

const STORAGE_KEY = 'roborealm_cloudline_save_v1';

const DEFAULT_SETTINGS: GameSettings = {
  lang: 'th',
  pixelQuality: 'retro',
  scanlines: false,
  sfxVolume: 0.65,
  bgmVolume: 0.35,
  invertY: false,
  forceTouchControls: false,
  sensitivity: 1.0,
};

function sanitizeLoadout(raw: Partial<MechLoadout> | undefined, fallback: MechLoadout): MechLoadout {
  return {
    ...fallback,
    ...(raw ?? {}),
    colors: { ...fallback.colors, ...(raw?.colors ?? {}) },
    tune: { ...fallback.tune, ...(raw?.tune ?? {}) },
  };
}

export function createDefaultSave(): SaveData {
  const freeParts = PARTS_CATALOG.filter((p) => p.cost === 0).map((p) => p.id);
  const baseLoadout: MechLoadout = JSON.parse(JSON.stringify(DEFAULT_LOADOUT));
  return {
    credits: 1200,
    unlockedParts: freeParts,
    loadout: baseLoadout,
    squadLoadouts: createStarterSquad(baseLoadout),
    activeSquadIndex: 0,
    achievements: [],
    missionRanks: {},
    arenaClears: [],
    openWorld: {
      collectedCrates: [],
      capturedRelays: [],
      defeatedBosses: [],
    },
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    const mainLoadout = sanitizeLoadout(parsed.loadout, def.loadout);
    const starter = createStarterSquad(mainLoadout);
    const squad =
      Array.isArray(parsed.squadLoadouts) && parsed.squadLoadouts.length === 3
        ? parsed.squadLoadouts.map((s, i) => sanitizeLoadout(s, starter[i]))
        : starter;
    const activeIdx =
      typeof parsed.activeSquadIndex === 'number' && parsed.activeSquadIndex >= 0 && parsed.activeSquadIndex <= 2
        ? parsed.activeSquadIndex
        : 0;
    return {
      credits: typeof parsed.credits === 'number' ? parsed.credits : def.credits,
      unlockedParts: Array.isArray(parsed.unlockedParts)
        ? Array.from(new Set([...def.unlockedParts, ...parsed.unlockedParts]))
        : def.unlockedParts,
      loadout: mainLoadout,
      squadLoadouts: squad,
      activeSquadIndex: activeIdx,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      missionRanks: parsed.missionRanks ?? {},
      arenaClears: Array.isArray(parsed.arenaClears) ? parsed.arenaClears : [],
      openWorld: {
        collectedCrates: Array.isArray(parsed.openWorld?.collectedCrates) ? parsed.openWorld!.collectedCrates : [],
        capturedRelays: Array.isArray(parsed.openWorld?.capturedRelays) ? parsed.openWorld!.capturedRelays : [],
        defeatedBosses: Array.isArray(parsed.openWorld?.defeatedBosses) ? parsed.openWorld!.defeatedBosses : [],
      },
      settings: { ...def.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createDefaultSave();
  }
}

export function encodeLoadoutCode(loadout: MechLoadout): string {
  try {
    return 'RR1-' + btoa(unescape(encodeURIComponent(JSON.stringify(loadout))));
  } catch {
    return '';
  }
}

export function decodeLoadoutCode(code: string): MechLoadout | null {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith('RR1-')) return null;
    const parsed = JSON.parse(decodeURIComponent(escape(atob(trimmed.slice(4))))) as Partial<MechLoadout>;
    const validIds = new Set(PARTS_CATALOG.map((p) => p.id));
    const slots: Array<keyof Pick<MechLoadout, 'head' | 'core' | 'arms' | 'legs' | 'wings' | 'primary' | 'missile' | 'melee'>> = [
      'head', 'core', 'arms', 'legs', 'wings', 'primary', 'missile', 'melee',
    ];
    for (const s of slots) {
      if (typeof parsed[s] !== 'string' || !validIds.has(parsed[s]!)) return null;
    }
    return sanitizeLoadout(parsed, DEFAULT_LOADOUT);
  } catch {
    return null;
  }
}

export function saveGameData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function resetSaveData(): SaveData {
  const fresh = createDefaultSave();
  saveGameData(fresh);
  return fresh;
}
