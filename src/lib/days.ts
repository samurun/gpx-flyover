import type { Day, Point } from "./gpx";

/** The files that make up each day, in order. */
export type Groups = Day[][];

const dateOf = (track: Day) => (track.date === null ? "" : new Date(track.date).toDateString());

const sameRecording = (a: Day, b: Day) =>
  a.name === b.name && a.date === b.date && a.points.length === b.points.length && a.distance === b.distance;

/**
 * Adds files to the days: one recorded on the date of an existing day joins it, any other becomes a
 * new day at the end. Existing days keep their order and grouping, and a file already there is skipped.
 */
export function addTracks(groups: Groups, tracks: Day[]): Groups {
  const next = groups.map((g) => [...g]);
  const sorted = [...tracks].sort((a, b) => (a.date ?? 0) - (b.date ?? 0) || a.name.localeCompare(b.name));
  for (const track of sorted) {
    if (next.some((g) => g.some((t) => sameRecording(t, track)))) continue;
    const date = dateOf(track);
    // files without a time stay on their own
    const day = date ? next.find((g) => g.some((t) => dateOf(t) === date)) : undefined;
    if (day) day.push(track);
    else next.push([track]);
  }
  return next;
}

/** One day from several recordings. The jump between two files is neither drawn nor counted. */
export function mergeDay(tracks: Day[]): Day {
  if (tracks.length === 1) return tracks[0];
  const points: Point[] = [];
  let offset = 0;
  for (const track of tracks) {
    track.points.forEach((p, i) => points.push({ ...p, dist: p.dist + offset, start: i === 0 }));
    offset += track.distance;
  }
  return {
    name: tracks.map((t) => t.name).join(" + "),
    date: tracks[0].date,
    credit: tracks.find((t) => t.credit)?.credit,
    points,
    distance: offset,
    gain: tracks.reduce((s, t) => s + t.gain, 0),
    maxEle: Math.max(...tracks.map((t) => t.maxEle)),
    minEle: Math.min(...tracks.map((t) => t.minEle)),
  };
}

export const mergeWithPrevious = (groups: Groups, i: number): Groups => [
  ...groups.slice(0, i - 1),
  [...groups[i - 1], ...groups[i]],
  ...groups.slice(i + 1),
];

/** Moves one file out of day `i` into a new day right after it. */
export const splitFile = (groups: Groups, i: number, file: number): Groups => [
  ...groups.slice(0, i),
  groups[i].filter((_, k) => k !== file),
  [groups[i][file]],
  ...groups.slice(i + 1),
];
