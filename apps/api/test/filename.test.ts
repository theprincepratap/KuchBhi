import { describe, expect, it } from 'vitest';
import {
  parseEpisode,
  parseSeasonFolder,
  parseTitle,
  slugify,
  subtitleLang,
} from '../src/library/filename';

describe('parseTitle', () => {
  it.each([
    ['The.Matrix.1999.1080p.BluRay.x264.mkv', 'The Matrix', 1999],
    ['Sintel (2010).mp4', 'Sintel', 2010],
    ['3 Idiots (2009) [1080p] [Hindi].mkv', '3 Idiots', 2009],
    ['RRR.2022.Hindi.1080p.WEB-DL.DDP5.1.H.264.mkv', 'RRR', 2022],
    ['1917.mkv', '1917', null],
    ['2012 (2009).mkv', '2012', 2009],
    ['Blade Runner 2049 (2017).mkv', 'Blade Runner 2049', 2017],
    ['Big_Buck_Bunny.mp4', 'Big Buck Bunny', null],
    ['Kantara.A.Legend.Chapter.1.2025.Tamil.720p.HDRip.mkv', 'Kantara A Legend Chapter 1', 2025],
  ])('%s', (file, title, year) => {
    expect(parseTitle(file)).toEqual({ title, year });
  });
});

describe('parseEpisode', () => {
  it('SxxEyy with episode title', () => {
    expect(parseEpisode('Panchayat - S02E03 - Bhaukal.mkv')).toMatchObject({
      title: 'Panchayat',
      season: 2,
      episode: 3,
      episodeTitle: 'Bhaukal',
    });
  });
  it('dotted scene names', () => {
    expect(parseEpisode('Breaking.Bad.S05E14.Ozymandias.1080p.WEB-DL.mkv')).toMatchObject({
      title: 'Breaking Bad',
      season: 5,
      episode: 14,
      episodeTitle: 'Ozymandias',
    });
  });
  it('double episodes', () => {
    expect(parseEpisode('Show.S01E01E02.mkv')).toMatchObject({
      season: 1,
      episode: 1,
      episodeEnd: 2,
    });
  });
  it('1x02 style', () => {
    expect(parseEpisode('Friends 3x07.avi')).toMatchObject({
      title: 'Friends',
      season: 3,
      episode: 7,
    });
  });
  it('anime absolute numbering only when allowed', () => {
    expect(parseEpisode('[SubsPlease] Frieren - 05 (1080p) [ABC123].mkv')).toBeNull();
    expect(
      parseEpisode('[SubsPlease] Frieren - 05 (1080p) [ABC123].mkv', {
        allowAbsolute: true,
        seasonHint: 2,
      }),
    ).toMatchObject({
      title: 'Frieren',
      season: 2,
      episode: 5,
    });
  });
  it('returns null for movies', () => {
    expect(parseEpisode('The.Matrix.1999.1080p.mkv')).toBeNull();
  });
});

describe('helpers', () => {
  it('season folders', () => {
    expect(parseSeasonFolder('Season 02')).toBe(2);
    expect(parseSeasonFolder('S3')).toBe(3);
    expect(parseSeasonFolder('Specials')).toBe(0);
    expect(parseSeasonFolder('Extras')).toBeNull();
  });
  it('subtitle language', () => {
    expect(subtitleLang('Sintel (2010).en.srt', 'Sintel (2010)')).toBe('en');
    expect(subtitleLang('Sintel (2010).Hindi.forced.srt', 'Sintel (2010)')).toBe('hi');
    expect(subtitleLang('Sintel (2010).srt', 'Sintel (2010)')).toBeNull();
  });
  it('slugify', () => {
    expect(slugify('Tom & Jerry: The Movie!')).toBe('tom-and-jerry-the-movie');
    expect(slugify('Amélie')).toBe('amelie');
  });
});
