import { describe, expect, it } from 'vitest';
import {
  bestMatch,
  matchScore,
  maturityFromCertification,
  nameSimilarity,
} from '../src/sync/match';

describe('matching', () => {
  it('scores exact and near names high', () => {
    expect(nameSimilarity('The Matrix', 'The Matrix')).toBe(1);
    expect(
      nameSimilarity('Spiderman Into the Spider Verse', 'Spider-Man: Into the Spider-Verse'),
    ).toBeGreaterThan(0.8);
    expect(nameSimilarity('Dangal', 'Interstellar')).toBeLessThan(0.3);
  });

  it('uses the year to pick between remakes', () => {
    const found = bestMatch({ name: 'Dune', year: 2021 }, [
      { name: 'Dune', year: 1984, popularity: 40 },
      { name: 'Dune', year: 2021, popularity: 200 },
    ]);
    expect(found?.item.year).toBe(2021);
  });

  it('rejects weak matches', () => {
    expect(
      bestMatch({ name: 'My Holiday Video', year: 2023 }, [{ name: 'Holiday', year: 2006 }]),
    ).toBeNull();
  });

  it('a wrong year costs more than a perfect name earns', () => {
    expect(matchScore({ name: 'Sintel', year: 2010 }, { name: 'Sintel', year: 1995 })).toBeLessThan(
      0.72,
    );
  });

  it('matches on original title too', () => {
    expect(
      bestMatch({ name: 'Kimi no Na wa', year: 2016 }, [
        { name: 'Your Name.', originalName: 'Kimi no Na wa.', year: 2016 },
      ]),
    ).not.toBeNull();
  });

  it('certifications never produce KIDS or 18+', () => {
    expect(maturityFromCertification('U')).toBe('TEEN');
    expect(maturityFromCertification('UA 7+')).toBe('TEEN');
    expect(maturityFromCertification('A')).toBe('ADULT_GENERAL');
    expect(maturityFromCertification('NC-17')).toBe('ADULT_GENERAL');
    expect(maturityFromCertification(null)).toBeNull();
  });
});
