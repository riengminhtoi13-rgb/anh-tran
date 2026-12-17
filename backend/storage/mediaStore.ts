import fs from 'fs';
import path from 'path';

export const MEDIA_DIR = path.resolve(process.cwd(), 'data', 'media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

export function sanitizeFilename(name: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|wav|mp4|srt)$/.test(name)) {
    return null;
  }
  const resolved = path.resolve(MEDIA_DIR, name);
  if (!resolved.startsWith(MEDIA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}
