import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOMS, orderRoomPhotos, type RoomPhoto } from './tower-config';

/** Folders searched for interior photos, most specific first (served paths under public/). */
const ROOM_DIRS = ['/photos/rooms', '/photos'];

/**
 * The interior photos that actually exist in public/photos/rooms and public/photos, read on the
 * server so new rooms appear by adding a file. Falls back to the configured list.
 */
export function findRoomPhotos(): RoomPhoto[] {
  const files: { dir: string; name: string }[] = [];
  for (const dir of ROOM_DIRS) {
    try {
      for (const entry of readdirSync(join(process.cwd(), 'public', dir), { withFileTypes: true })) {
        if (entry.isFile()) files.push({ dir, name: entry.name });
      }
    } catch {
      // Folder missing: skip it.
    }
  }
  const found = orderRoomPhotos(files);
  return found.length > 0 ? found : ROOMS;
}
