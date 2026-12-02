import { describe, expect, it } from 'vitest';
import { parseM3u } from '../src/providers/m3u';

describe('M3U parsing', () => {
  it('reads channels with tvg attributes and skips non-http entries', () => {
    const list = parseM3u(`#EXTM3U
#EXTINF:-1 tvg-id="dd" tvg-name="DD National" tvg-logo="https://x/dd.png" group-title="News",DD National HD
https://example.com/dd/index.m3u8
#EXTINF:-1,No Attrs
http://example.com/b.m3u8
#EXTINF:-1,Local file
/etc/passwd
`);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      name: 'DD National',
      logo: 'https://x/dd.png',
      group: 'News',
      url: 'https://example.com/dd/index.m3u8',
    });
    expect(list[1]).toMatchObject({ name: 'No Attrs', group: 'Channels' });
  });
});
