import { netMode } from '../net';

// Phones remember their seat so a refresh / screen lock rejoins the same player.
// In ?net=local test mode every tab is its own "phone", so use per-tab sessionStorage instead.
const store = (): Storage => (netMode() === 'local' ? sessionStorage : localStorage);

export interface SavedSeat {
  room: string;
  playerId: string;
  name: string;
  avatar?: string;
  savedAt: number;
}

const SEAT_KEY = 'couchchaos.seat';
const NAME_KEY = 'couchchaos.lastName';
const SETTINGS_KEY = 'couchchaos.hostSettings';

function read<T>(key: string, s = store()): T | null {
  try {
    const v = s.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown, s = store()) {
  try {
    s.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode / quota: ignore */
  }
}

export const loadSeat = () => read<SavedSeat>(SEAT_KEY);
export const saveSeat = (seat: SavedSeat) => write(SEAT_KEY, seat);
export const clearSeat = () => store().removeItem(SEAT_KEY);
export const loadLastName = () => read<string>(NAME_KEY) ?? '';
export const saveLastName = (n: string) => write(NAME_KEY, n);
export const loadHostSettings = <T,>() => read<T>(SETTINGS_KEY, localStorage);
export const saveHostSettings = (s: unknown) => write(SETTINGS_KEY, s, localStorage);
