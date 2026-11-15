// Reads age rules out of a source's own sentences. Only clear, explicit wording
// counts; anything else leaves the field empty ("Age requirement not listed").
// The sentence it came from is kept so a reviewer can check it.

export interface AgeFacts {
  /** Youngest age allowed, or 0 when the source says all ages. */
  minAge: number | null;
  /** Volunteers younger than this need an adult with them. */
  guardianRequiredUnder: number | null;
  evidence: string | null;
}

const PLAUSIBLE = (n: number) => n >= 5 && n <= 21;

const MIN_AGE = [
  /\bages?\s+(\d{1,2})\s*(?:\+|and\s+(?:up|older|above|over)|or\s+older)/i,
  /\bfor\s+ages\s+(\d{1,2})\s*\+/i,
  /\b(?:must|should)\s+be\s+(?:at\s+least\s+)?(\d{1,2})\s*(?:years?\s+(?:old|of\s+age))?\s*(?:or|and)\s+(?:older|up|above)\b/i,
  /\bat\s+least\s+(\d{1,2})\s+years?\s+(?:old|of\s+age)\b/i,
  /\b(\d{1,2})\s+years?\s+(?:old|of\s+age)\s+(?:or|and)\s+(?:older|up|above)\b/i,
];

const GUARDIAN =
  /\b(?:under|younger\s+than|below)\s+(?:the\s+age\s+of\s+|age\s+)?(\d{1,2})\b[^.!?]{0,90}?\b(?:accompanied|adult\s+supervision|supervised|with\s+an?\s+(?:adult|parent|guardian)|chaperone|parent\s*(?:\/|or)\s*guardian)/i;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+|\s\|\s/).map((s) => s.trim()).filter(Boolean);

export function readAges(text: string): AgeFacts {
  let minAge: number | null = null;
  let guardianRequiredUnder: number | null = null;
  const evidence: string[] = [];
  for (const sentence of sentences(text)) {
    let used = false;
    if (minAge === null) {
      for (const re of MIN_AGE) {
        const m = re.exec(sentence);
        if (m && PLAUSIBLE(Number(m[1]))) {
          minAge = Number(m[1]);
          used = true;
          break;
        }
      }
      if (minAge === null && /\ball\s+ages\b[^.!?]{0,40}\b(?:welcome|are\s+invited|can\s+(?:join|participate|volunteer))/i.test(sentence)) {
        minAge = 0;
        used = true;
      }
    }
    if (guardianRequiredUnder === null) {
      const g = GUARDIAN.exec(sentence);
      if (g && PLAUSIBLE(Number(g[1]))) {
        guardianRequiredUnder = Number(g[1]);
        used = true;
      }
    }
    if (used) evidence.push(sentence.length > 240 ? `${sentence.slice(0, 237)}...` : sentence);
  }
  // "ages 13+ ... younger than 16 with an adult" is consistent; a guardian age at
  // or below the minimum isn't, so neither is trusted.
  if (minAge !== null && guardianRequiredUnder !== null && guardianRequiredUnder <= minAge) {
    return { minAge: null, guardianRequiredUnder: null, evidence: null };
  }
  return { minAge, guardianRequiredUnder, evidence: evidence.length ? evidence.join(" ") : null };
}
