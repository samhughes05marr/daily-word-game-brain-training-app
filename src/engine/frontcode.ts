/**
 * Front coding for sorted lowercase word lists.
 * Each entry = one marker char (shared-prefix length, 0-9 then A-Z) + the new suffix (a-z).
 * Roughly halves the raw size of a sorted word list and decodes in a single pass.
 */
const MARK = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function encodeFrontCoded(words: readonly string[]): string {
  const sorted = [...new Set(words)].sort();
  let prev = '';
  let out = '';
  for (const w of sorted) {
    let p = 0;
    const max = Math.min(prev.length, w.length, MARK.length - 1);
    while (p < max && prev[p] === w[p]) p++;
    out += MARK[p] + w.slice(p);
    prev = w;
  }
  return out;
}

export function decodeFrontCoded(s: string): string[] {
  const out: string[] = [];
  let prev = '';
  let i = 0;
  while (i < s.length) {
    const p = MARK.indexOf(s[i]);
    let j = i + 1;
    while (j < s.length && s.charCodeAt(j) >= 97) j++;
    const w = prev.slice(0, p) + s.slice(i + 1, j);
    out.push(w);
    prev = w;
    i = j;
  }
  return out;
}
