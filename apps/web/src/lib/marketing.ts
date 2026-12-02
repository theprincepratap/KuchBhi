/**
 * Static marketing content for the logged-out landing page.
 * Real categories come from the database from Step 2 onward. The 18+ category is
 * intentionally absent here: it is never advertised publicly.
 */
export const previewCategories = [
  { slug: 'movies', name: 'Movies', emoji: '🎬', from: '#e11d48', to: '#f97316' },
  { slug: 'tv-serials', name: 'TV Serials', emoji: '📺', from: '#7c3aed', to: '#db2777' },
  { slug: 'web-series', name: 'Web Series', emoji: '🎞️', from: '#0ea5e9', to: '#6366f1' },
  { slug: 'cricket', name: 'Cricket', emoji: '🏏', from: '#16a34a', to: '#0d9488' },
  { slug: 'sports', name: 'Sports', emoji: '⚽', from: '#2563eb', to: '#06b6d4' },
  { slug: 'anime', name: 'Anime', emoji: '🍥', from: '#ec4899', to: '#f59e0b' },
  { slug: 'k-drama', name: 'K-Drama', emoji: '🇰🇷', from: '#f43f5e', to: '#a855f7' },
  { slug: 'documentaries', name: 'Documentaries', emoji: '🎥', from: '#65a30d', to: '#ca8a04' },
  { slug: 'stand-up', name: 'Stand-up', emoji: '😂', from: '#eab308', to: '#ef4444' },
  { slug: 'music', name: 'Music', emoji: '🎵', from: '#8b5cf6', to: '#06b6d4' },
  { slug: 'live-tv', name: 'Live TV & News', emoji: '📡', from: '#dc2626', to: '#7f1d1d' },
  { slug: 'kids', name: 'Kids', emoji: '🧸', from: '#22c55e', to: '#facc15' },
  { slug: 'podcasts', name: 'Podcasts', emoji: '🎙️', from: '#64748b', to: '#0ea5e9' },
  { slug: 'short-films', name: 'Short Films', emoji: '🎬', from: '#be185d', to: '#4338ca' },
  { slug: 'regional', name: 'Regional', emoji: '🌐', from: '#ea580c', to: '#15803d' },
] as const;

export const features = [
  {
    icon: 'gift',
    title: 'Free, always',
    body: 'No subscription, no card, no trial that runs out. Get an invite and start watching.',
  },
  {
    icon: 'users',
    title: 'A profile for everyone',
    body: 'Up to 5 profiles per account, each with its own list, history and recommendations.',
  },
  {
    icon: 'monitor',
    title: 'Watch anywhere',
    body: 'Phone, laptop, smart TV or Chromecast. Install KuchBhi as an app straight from your browser.',
  },
] as const;

export const faqs = [
  {
    q: 'What can I watch on KuchBhi?',
    a: 'Movies, TV serials, web series, live cricket and sports, anime, K-dramas, documentaries, stand-up, music, kids shows and regional content in many Indian languages.',
  },
  {
    q: 'Is KuchBhi really free?',
    a: 'Yes. There is no subscription and no payment details are needed. KuchBhi is invite-only: ask the admin for a link. Your account keeps your profiles, My List and watch history in sync.',
  },
  {
    q: 'Where can I watch?',
    a: 'In any modern browser, on phones and tablets, and on smart TVs and Chromecast. Install KuchBhi as an app straight from your browser.',
  },
  {
    q: 'Is KuchBhi good for kids?',
    a: 'Yes. Kids profiles only see kids-rated titles, and leaving a Kids profile needs your account PIN. Restrictions are enforced on our servers, not just in the app.',
  },
  {
    q: 'How many profiles can I create?',
    a: 'Up to 5 profiles per account, each with its own recommendations, watch history and optional PIN lock.',
  },
] as const;
