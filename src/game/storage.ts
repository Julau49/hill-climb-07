import { DEFAULT_SAVE } from './catalog';
import type { SaveData } from './types';

const STORAGE_KEY = 'hill_climb_07_save_v1';

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      credits: typeof parsed.credits === 'number' ? Math.max(0, Math.floor(parsed.credits)) : DEFAULT_SAVE.credits,
      parts: typeof parsed.parts === 'number' ? Math.max(0, Math.floor(parsed.parts)) : DEFAULT_SAVE.parts,
      upgrades: { ...DEFAULT_SAVE.upgrades, ...(parsed.upgrades || {}) },
      loadout: { ...DEFAULT_SAVE.loadout, ...(parsed.loadout || {}) },
      unlocked: {
        wheels: parsed.unlocked?.wheels?.length ? parsed.unlocked.wheels : [...DEFAULT_SAVE.unlocked.wheels],
        spoilers: parsed.unlocked?.spoilers?.length ? parsed.unlocked.spoilers : [...DEFAULT_SAVE.unlocked.spoilers],
        paints: parsed.unlocked?.paints?.length ? parsed.unlocked.paints : [...DEFAULT_SAVE.unlocked.paints],
        rollbars: parsed.unlocked?.rollbars?.length ? parsed.unlocked.rollbars : [...DEFAULT_SAVE.unlocked.rollbars],
        roofs: parsed.unlocked?.roofs?.length ? parsed.unlocked.roofs : [...DEFAULT_SAVE.unlocked.roofs],
      },
      records: { ...DEFAULT_SAVE.records, ...(parsed.records || {}) },
      unlockedBiomes: parsed.unlockedBiomes?.length ? parsed.unlockedBiomes : ['alpine'],
      selectedBiome: parsed.selectedBiome || 'alpine',
      muted: Boolean(parsed.muted),
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors on private browsing
  }
}

export function resetSave(): SaveData {
  const fresh = structuredClone(DEFAULT_SAVE);
  persistSave(fresh);
  return fresh;
}
