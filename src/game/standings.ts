import type { PlayerPublic } from '../net/protocol';

/** Players sorted by score with shared ranks for ties (1, 2, 2, 4). */
export function standings(players: PlayerPublic[]) {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return sorted.map((p) => ({ player: p, rank: sorted.findIndex((q) => q.score === p.score) + 1 }));
}

export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
