import { DEFAULT_LOADOUT, PARTS_CATALOG } from './data/catalog';
import { GameSettings, SaveData } from './types';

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

export function createDefaultSave(): SaveData {
  const freeParts = PARTS_CATALOG.filter((p) => p.cost === 0).map((p) => p.id);
  return {
    credits: 1200,
    unlockedParts: freeParts,
    loadout: JSON.parse(JSON.stringify(DEFAULT_LOADOUT)),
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
    return {
      credits: typeof parsed.credits === 'number' ? parsed.credits : def.credits,
      unlockedParts: Array.isArray(parsed.unlockedParts)
        ? Array.from(new Set([...def.unlockedParts, ...parsed.unlockedParts]))
        : def.unlockedParts,
      loadout: {
        ...def.loadout,
        ...(parsed.loadout ?? {}),
        colors: { ...def.loadout.colors, ...(parsed.loadout?.colors ?? {}) },
        tune: { ...def.loadout.tune, ...(parsed.loadout?.tune ?? {}) },
      },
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
