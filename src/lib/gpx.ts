import { readFit } from "./fit";
import { UserError } from "./i18n";

export type Point = {
  lat: number;
  lon: number;
  ele: number;
  time: number | null;
  /** metres from the start of the day */
  dist: number;
  /** first point of another recording within the same day */
  start?: boolean;
};

export type Day = {
  name: string;
  /** who the route data belongs to, when the file says so */
  credit?: string;
  date: number | null;
  points: Point[];
  distance: number;
  gain: number;
  maxEle: number;
  minEle: number;
};

export function haversine(aLat: number, aLon: number, bLat: number, bLon: number) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLon - aLon) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

type Raw = { lat: number; lon: number; ele: number | null; time: number | null };

export function parseGpx(xml: string, fileName: string): Day {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw new UserError("gpxBad", fileName);
  const raw: Raw[] = [];
  for (const el of Array.from(doc.getElementsByTagName("trkpt"))) {
    const lat = Number(el.getAttribute("lat"));
    const lon = Number(el.getAttribute("lon"));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const ele = el.getElementsByTagName("ele")[0]?.textContent;
    const time = el.getElementsByTagName("time")[0]?.textContent;
    const parsed = time ? Date.parse(time) : NaN;
    raw.push({ lat, lon, ele: ele ? Number(ele) : null, time: Number.isFinite(parsed) ? parsed : null });
  }
  if (raw.length < 2) throw new UserError("gpxEmpty", fileName);
  const credit = doc.querySelector("metadata > copyright")?.getAttribute("author") ?? undefined;
  return { ...buildDay(raw, fileName), credit };
}

export function parseFit(buffer: ArrayBuffer, fileName: string): Day {
  let raw: Raw[];
  try {
    raw = readFit(buffer);
  } catch {
    throw new UserError("fitBad", fileName);
  }
  if (raw.length < 2) throw new UserError("fitEmpty", fileName);
  return buildDay(raw, fileName);
}

/** Smooths GPS jitter, then computes distance and elevation gain. */
function buildDay(raw: Raw[], name: string): Day {
  const smooth = raw.map((p, i) => {
    const win = raw.slice(Math.max(0, i - 1), i + 2);
    const mean = (f: (q: Raw) => number) => win.reduce((s, q) => s + f(q), 0) / win.length;
    return { ...p, lat: mean((q) => q.lat), lon: mean((q) => q.lon), ele: mean((q) => q.ele ?? 0) };
  });
  const points: Point[] = [];
  let dist = 0;
  for (let i = 0; i < smooth.length; i++) {
    const p = smooth[i];
    const last = points[points.length - 1];
    if (last) {
      const step = haversine(last.lat, last.lon, p.lat, p.lon);
      if (step < 1.5 && i !== smooth.length - 1) continue;
      dist += step;
    }
    points.push({ lat: p.lat, lon: p.lon, ele: p.ele, time: p.time, dist });
  }
  let gain = 0;
  let ref = points[0].ele;
  for (const p of points) {
    if (p.ele - ref > 1.5) {
      gain += p.ele - ref;
      ref = p.ele;
    } else if (ref - p.ele > 1.5) ref = p.ele;
  }
  const eles = points.map((p) => p.ele);
  return {
    name,
    date: points[0].time,
    points,
    distance: dist,
    gain,
    maxEle: eles.reduce((m, e) => Math.max(m, e), -Infinity),
    minEle: eles.reduce((m, e) => Math.min(m, e), Infinity),
  };
}
