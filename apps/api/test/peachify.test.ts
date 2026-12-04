import { describe, expect, it } from 'vitest';
import { PeachifyProvider } from '../src/providers/peachify';
import { ProviderRegistry } from '../src/providers/registry';

describe('PeachifyProvider', () => {
  it('builds a movie embed URL from a valid TMDB ID', () => {
    expect(new PeachifyProvider('LICENSED').embedUrl(603)).toBe(
      'https://peachify.pro/embed/movie/603',
    );
  });

  it('rejects invalid TMDB IDs', () => {
    expect(() => new PeachifyProvider('LICENSED').embedUrl(0)).toThrow(RangeError);
    expect(() => new PeachifyProvider('LICENSED').embedUrl(1.5)).toThrow(RangeError);
  });

  it('keeps the provider out of the stream registry while pending', () => {
    const registry = new ProviderRegistry();
    registry.register(new PeachifyProvider('PENDING'));
    expect(registry.streamProviders()).toHaveLength(0);
  });

  it('allows the provider through the registry when licensed', () => {
    const registry = new ProviderRegistry();
    registry.register(new PeachifyProvider('LICENSED'));
    expect(registry.streamProviders().map((provider) => provider.info.id)).toContain('peachify');
  });
});
