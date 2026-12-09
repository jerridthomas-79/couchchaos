// Family-friendly player names: 1–12 characters, simple charset, no rude words (incl. leetspeak).

export const NAME_MAX = 12;

// Kept short and obvious on purpose. Matched against a normalized, letters-only version of the name.
const BAD = [
  'fuck', 'fuk', 'fck', 'shit', 'bitch', 'btch', 'cunt', 'dick', 'cock', 'pussy', 'penis', 'vagina',
  'boob', 'tits', 'titty', 'slut', 'whore', 'bastard', 'asshole', 'arse', 'damn', 'crap', 'piss', 'wank',
  'twat', 'porn', 'sex', 'nude', 'naked', 'nazi', 'hitler', 'rape', 'kill', 'die', 'retard', 'fag', 'dyke',
  'nigg', 'nigga', 'chink', 'spic', 'kike', 'homo', 'queer', 'anal', 'anus', 'butthole', 'poop', 'stfu', 'wtf',
  'milf', 'horny', 'sexy', 'cum', 'jizz', 'dildo', 'hoe', 'thot', 'weed', 'drug', 'meth',
];
// Whole-word-only entries (would cause false positives as substrings, e.g. "Cassie", "Diego").
const BAD_WORDS = new Set(['spic', 'cock', 'rape', 'meth', 'anus', 'ass', 'die', 'hoe', 'cum', 'sex', 'anal', 'homo', 'kill', 'weed', 'drug', 'damn', 'crap', 'poop', 'arse']);

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', $: 's', '7': 't', '8': 'b', '9': 'g', '+': 't' };

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split('')
    .map((ch) => LEET[ch] ?? ch)
    .join('');
}

export function cleanName(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N} '\-.!?]/gu, '') // letters, numbers, space and a little punctuation (no emoji)
    .replace(/\s+/g, ' ')
    .trimStart()
    .slice(0, NAME_MAX);
}

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

export function checkName(raw: string): NameCheck {
  const name = cleanName(raw).trim();
  if (!name) return { ok: false, reason: 'Type a name first' };
  if (name.length > NAME_MAX) return { ok: false, reason: `Max ${NAME_MAX} characters` };
  if (isRude(name)) return { ok: false, reason: 'Let’s pick a friendlier name' };
  return { ok: true, name };
}

/** True if the text contains a rude word (also used for typed answers in the games). */
export function isRude(text: string, allow: string[] = []): boolean {
  const n = normalize(text);
  const squashed = n.replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1'); // "fuuuck" → "fuck"
  const plain = n.replace(/[^a-z]/g, '');
  const words = n.split(/[^a-z]+/).filter(Boolean);
  const bad = (w: string) => BAD_WORDS.has(w) && !allow.includes(w);
  const substrHit = BAD.some((b) => !BAD_WORDS.has(b) && !allow.includes(b) && (plain.includes(b) || squashed.includes(b)));
  const wordHit = words.some((w) => bad(w) || bad(w.replace(/(.)\1+/g, '$1'))) || bad(plain);
  return substrHit || wordHit;
}
