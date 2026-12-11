import { DateKey, PhotoEntry } from '../types';
import { compareKey, monthEndKey, monthStartKey } from './dates';

export const DEFAULT_POSES = [
  'Front relaxed', 'Back relaxed', 'Left side', 'Right side',
  'Front double biceps', 'Back double biceps', 'Side chest', 'Abs & thighs',
];

export const poseKey = (p: string) => p.trim().toLowerCase();
export function posesInUse(photos: PhotoEntry[]): string[] {
  const seen = new Map<string, string>();
  for (const p of DEFAULT_POSES) seen.set(poseKey(p), p);
  for (const ph of photos) if (!seen.has(poseKey(ph.pose))) seen.set(poseKey(ph.pose), ph.pose);
  return [...seen.values()];
}
const forPose = (photos: PhotoEntry[], pose: string) =>
  photos.filter((p) => poseKey(p.pose) === poseKey(pose)).sort((a, b) => compareKey(a.date, b.date) || (a.createdAt < b.createdAt ? -1 : 1));

/** Most recent photo of a pose, optionally strictly before a date (used for the ghost overlay). */
export function latestForPose(photos: PhotoEntry[], pose: string, before?: DateKey): PhotoEntry | undefined {
  const list = forPose(photos, pose).filter((p) => !before || compareKey(p.date, before) < 0);
  return list[list.length - 1];
}
export const photosOn = (photos: PhotoEntry[], date: DateKey) => photos.filter((p) => p.date === date);

export interface PosePair { pose: string; before?: PhotoEntry; after?: PhotoEntry }
/** For each pose with a photo this month: `after` = last of the month, `before` = first of the month (or, if only one, the last one before the month). */
export function monthPairs(photos: PhotoEntry[], y: number, m0: number): PosePair[] {
  const s = monthStartKey(y, m0), e = monthEndKey(y, m0);
  const out: PosePair[] = [];
  for (const pose of posesInUse(photos)) {
    const all = forPose(photos, pose);
    const inM = all.filter((p) => compareKey(p.date, s) >= 0 && compareKey(p.date, e) <= 0);
    if (!inM.length) continue;
    const after = inM[inM.length - 1];
    let before: PhotoEntry | undefined = inM.length > 1 ? inM[0] : undefined;
    if (!before) before = [...all].filter((p) => compareKey(p.date, s) < 0).pop();
    out.push({ pose, before, after });
  }
  return out;
}
