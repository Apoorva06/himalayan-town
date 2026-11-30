import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULTS, sanitise, type Settings } from './sanitise';

type Store = Settings & { set: (patch: Partial<Settings>) => void; reset: () => void };

// until the visitor chooses, follow the operating system's reduced-motion preference
const INITIAL: Settings = { ...DEFAULTS, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches };

export const useSettings = create<Store>()(
  persist(
    (set) => ({
      ...INITIAL,
      set: (patch) => set((s) => sanitise({ ...s, ...patch })),
      reset: () => set(INITIAL),
    }),
    {
      name: 'himalayan-town-settings',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // stored data may be old or hand-edited, so validate it on load
      merge: (saved, current) => ({ ...current, ...sanitise(saved, INITIAL) }),
    },
  ),
);
