import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type GiftStage =
  | 'tree'
  | 'inspect'
  | 'shake'
  | 'guess'
  | 'unwrap_ribbon'
  | 'unwrap_paper'
  | 'open_lid'
  | 'reveal';

interface GiftState {
  // Persisted progress
  openedIds: string[];
  guesses: Record<string, number>;
  musicEnabled: boolean;

  // Ephemeral interaction state
  selectedGiftId: string | null;
  stage: GiftStage;
  shakeProgress: number; // 0..1 continuous physical shake energy
  shakePulse: number;
  ribbonUntied: boolean;
  tearRatio: number; // 0..1 organic mask torn percentage
  paperCleared: boolean;
  lidOpened: boolean;
  showFinale: boolean;
  hasSeenIntro: boolean;

  // Forest interactivity pulses
  treeSparklePulse: number;
  lampBurstPulse: number;
  shootingStarPulse: number;

  // Actions
  toggleMusic: () => void;
  dismissIntro: () => void;
  selectGift: (id: string) => void;
  backToTree: () => void;
  setStage: (stage: GiftStage) => void;
  addShakeEnergy: (amount: number) => number;
  submitGuess: (giftId: string, optionIndex: number) => void;
  untieRibbon: () => void;
  setTearRatio: (ratio: number) => void;
  clearPaper: () => void;
  openLid: () => void;
  openFinale: () => void;
  closeFinale: () => void;
  resetProgress: () => void;
  triggerTreeSparkle: () => void;
  triggerLampBurst: () => void;
  triggerShootingStar: () => void;
}

export const useGiftStore = create<GiftState>()(
  persist(
    (set, get) => ({
      openedIds: [],
      guesses: {},
      musicEnabled: false,

      selectedGiftId: null,
      stage: 'tree',
      shakeProgress: 0,
      shakePulse: 0,
      ribbonUntied: false,
      tearRatio: 0,
      paperCleared: false,
      lidOpened: false,
      showFinale: false,
      hasSeenIntro: false,

      treeSparklePulse: 0,
      lampBurstPulse: 0,
      shootingStarPulse: 0,

      toggleMusic: () => set((s) => ({ musicEnabled: !s.musicEnabled })),
      dismissIntro: () => set({ hasSeenIntro: true }),

      selectGift: (id) => {
        const alreadyOpened = get().openedIds.includes(id);
        set({
          selectedGiftId: id,
          stage: alreadyOpened ? 'reveal' : 'inspect',
          shakeProgress: 0,
          shakePulse: 0,
          ribbonUntied: alreadyOpened,
          tearRatio: alreadyOpened ? 1 : 0,
          paperCleared: alreadyOpened,
          lidOpened: alreadyOpened,
          showFinale: false,
        });
      },

      backToTree: () =>
        set({
          selectedGiftId: null,
          stage: 'tree',
          shakeProgress: 0,
          ribbonUntied: false,
          tearRatio: 0,
          paperCleared: false,
          lidOpened: false,
        }),

      setStage: (stage) => set({ stage }),

      addShakeEnergy: (amount) => {
        const next = Math.min(1, get().shakeProgress + amount);
        set({
          shakeProgress: next,
          shakePulse: Date.now(),
        });
        return next;
      },

      submitGuess: (giftId, optionIndex) =>
        set((s) => ({
          guesses: { ...s.guesses, [giftId]: optionIndex },
          stage: 'unwrap_ribbon',
        })),

      untieRibbon: () => set({ ribbonUntied: true }),
      setTearRatio: (ratio) => set({ tearRatio: Math.min(1, Math.max(0, ratio)) }),
      clearPaper: () => set({ tearRatio: 1, paperCleared: true }),

      openLid: () => {
        const { selectedGiftId, openedIds } = get();
        const nextOpened =
          selectedGiftId && !openedIds.includes(selectedGiftId)
            ? [...openedIds, selectedGiftId]
            : openedIds;
        set({ lidOpened: true, openedIds: nextOpened });
      },

      openFinale: () => set({ showFinale: true }),
      closeFinale: () => set({ showFinale: false }),

      resetProgress: () =>
        set({
          openedIds: [],
          guesses: {},
          selectedGiftId: null,
          stage: 'tree',
          shakeProgress: 0,
          ribbonUntied: false,
          tearRatio: 0,
          paperCleared: false,
          lidOpened: false,
          showFinale: false,
        }),

      triggerTreeSparkle: () => set({ treeSparklePulse: Date.now() }),
      triggerLampBurst: () => set({ lampBurstPulse: Date.now() }),
      triggerShootingStar: () => set({ shootingStarPulse: Date.now() }),
    }),
    {
      name: 'nochebuena-encantada-v3-state',
      partialize: (state) => ({
        openedIds: state.openedIds,
        guesses: state.guesses,
      }),
    },
  ),
);
