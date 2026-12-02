import { realpath } from 'node:fs/promises';
import { isAbsolute, normalize, resolve, sep } from 'node:path';

/** Resolve a library-relative path, refusing anything that escapes MEDIA_ROOT (../, symlinks). */
export async function resolveInRoot(root: string, ref: string): Promise<string | null> {
  if (!ref || isAbsolute(ref) || ref.includes('\0')) return null;
  const rootReal = await realpath(root).catch(() => null);
  if (!rootReal) return null;
  const candidate = resolve(rootReal, normalize(ref));
  const real = await realpath(candidate).catch(() => null);
  if (!real) return null;
  return real === rootReal || real.startsWith(rootReal + sep) ? real : null;
}

const TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  ts: 'video/mp2t',
  m2ts: 'video/mp2t',
  wmv: 'video/x-ms-wmv',
};
export const contentTypeFor = (file: string) =>
  TYPES[file.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
