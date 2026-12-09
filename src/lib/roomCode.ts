// 4-letter room codes. No confusing characters (O/0, I/1/L, Q) and no digits at all.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPRSTUVWXYZ';
export const CODE_LENGTH = 4;

// Codes we never show on a family TV (checked as substrings of the code).
const BLOCKED = ['ASS', 'FUK', 'FUC', 'FCK', 'SHT', 'CUM', 'TWT', 'DMN', 'SEX', 'XXX', 'KKK', 'NAZ', 'POO', 'PEE', 'BUTT', 'DUMB', 'HATE', 'KILL', 'DEAD', 'DRUG', 'PUKE', 'STUPID', 'DICK', 'DIK', 'TIT', 'WTF', 'STFU', 'GAY', 'FAG', 'CNT', 'PRN', 'NUD', 'HELL', 'DAMN', 'CRAP', 'PISS', 'WANK', 'JERK'];

export function generateRoomCode(rand: () => number = Math.random): string {
  for (;;) {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
    if (!BLOCKED.some((b) => code.includes(b))) return code;
  }
}

/** Normalize user input: uppercase, map look-alikes to what the TV could have shown, keep valid letters. */
export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/0/g, 'O')
    .split('')
    .filter((ch) => /[A-Z]/.test(ch))
    .join('')
    .slice(0, CODE_LENGTH);
}

export const isValidRoomCode = (code: string) =>
  code.length === CODE_LENGTH && [...code].every((ch) => CODE_ALPHABET.includes(ch));
