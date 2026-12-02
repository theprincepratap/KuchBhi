/** Built-in profile avatars: an emoji on a gradient. Stored on the profile as "avatar-N". */
export const avatars = [
  { id: 'avatar-1', emoji: '😎', from: '#e11d48', to: '#f97316' },
  { id: 'avatar-2', emoji: '🦁', from: '#f59e0b', to: '#ea580c' },
  { id: 'avatar-3', emoji: '🐼', from: '#22c55e', to: '#0d9488' },
  { id: 'avatar-4', emoji: '🦊', from: '#f97316', to: '#dc2626' },
  { id: 'avatar-5', emoji: '🐯', from: '#eab308', to: '#f97316' },
  { id: 'avatar-6', emoji: '👾', from: '#8b5cf6', to: '#ec4899' },
  { id: 'avatar-7', emoji: '🚀', from: '#2563eb', to: '#06b6d4' },
  { id: 'avatar-8', emoji: '🏏', from: '#16a34a', to: '#65a30d' },
  { id: 'avatar-9', emoji: '🎧', from: '#0ea5e9', to: '#6366f1' },
  { id: 'avatar-10', emoji: '🌸', from: '#ec4899', to: '#f43f5e' },
  { id: 'avatar-11', emoji: '🧸', from: '#facc15', to: '#22c55e' },
  { id: 'avatar-12', emoji: '🐉', from: '#14b8a6', to: '#4338ca' },
] as const;

export function avatarById(id: string) {
  return avatars.find((a) => a.id === id) ?? avatars[0];
}
