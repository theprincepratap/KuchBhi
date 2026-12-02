import { describe, expect, it } from 'vitest';
import { distance, wordScore } from '../src/search/fuzzy';

describe('fuzzy search', () => {
  it('distance with transpositions', () => {
    expect(distance('matrix', 'matirx', 2)).toBe(1);
    expect(distance('sholay', 'sholey', 2)).toBe(1);
    expect(distance('abc', 'xyz', 1)).toBe(2);
  });
  it('typos allowed by word length', () => {
    expect(wordScore('dangl', 'dangal', false)).toBeGreaterThan(0); // 1 typo, 5 letters
    expect(wordScore('rrr', 'rrr', false)).toBe(1);
    expect(wordScore('rra', 'rrr', false)).toBe(0); // short words must be exact
    expect(wordScore('interstlar', 'interstellar', false)).toBeGreaterThan(0);
  });
  it('prefix matching only for the word being typed', () => {
    expect(wordScore('pancha', 'panchayat', true)).toBe(0.9);
    expect(wordScore('pancha', 'panchayat', false)).toBe(0);
    expect(wordScore('buk', 'buck', true)).toBeGreaterThan(0); // typing, one typo
    expect(wordScore('buk', 'buck', false)).toBe(0); // finished short word: exact only
    expect(wordScore('panchyat', 'panchayat', false)).toBeGreaterThan(0);
  });
});
