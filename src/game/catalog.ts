import type { MiniGameId } from './types';

/** Display info for each mini-game (shared by host + phones). */
export interface MiniGameInfo {
  id: MiniGameId;
  title: string;
  titleAsset: string; // manifest id of the title-card illustration
  tagline: string;
  rules: string[];
  ready: boolean; // false until the mini-game is built
}

export const CATALOG: Record<MiniGameId, MiniGameInfo> = {
  hottake: {
    id: 'hottake',
    title: 'Hot Take Meter',
    titleAsset: 'title_hottake',
    tagline: 'How well do you know each other?',
    rules: [
      'One player is in the spotlight and secretly sets the real answer from 0 to 10.',
      'Everyone else guesses with their slider.',
      'Closest guess wins big. Spotlight players score when someone nails it!',
    ],
    ready: true,
  },
  fakeout: {
    id: 'fakeout',
    title: 'Fake Out',
    titleAsset: 'title_fakeout',
    tagline: 'Fool your friends, find the truth.',
    rules: [
      'A weird-but-true fact appears with one word missing.',
      'Write a fake answer that sounds true enough to fool everyone.',
      'Then find the real answer. +500 for the truth, +250 for each player your fake fools!',
    ],
    ready: true,
  },
  doodledash: {
    id: 'doodledash',
    title: 'Doodle Dash',
    titleAsset: 'title_doodledash',
    tagline: 'Draw fast. Guess faster.',
    rules: ['Coming in Phase 5'],
    ready: false,
  },
};

export const readyGames = (): MiniGameId[] => (Object.keys(CATALOG) as MiniGameId[]).filter((id) => CATALOG[id].ready);
