/**
 * Editions. Puzzles are a pure function of the date, so changing a generator would silently
 * change every day already played (and break their answer reviews). Instead, days before
 * EDITION2_START keep the frozen 2026 generators (puzzles/v1) and the six-event card; from that
 * date the card gains a numbers event and Tangle, Switcheroo and Bluff use their new generators.
 */
export const EDITION2_START = '2027-01-02';
export type Edition = 1 | 2;
export const editionOf = (iso: string): Edition => (iso >= EDITION2_START ? 2 : 1);
