import * as maplibregl from "maplibre-gl";
import type { Day, Point } from "./gpx";
import { DEFAULT_LAYOUT, type Group, type Layout } from "./layout";
import { MAP_STYLES, type Frame, type MapStyle } from "./look";

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
/** the hiker dot and the path already walked */
const ACTIVE = "#0a84ff";

const INTRO = 2.5;
const TRANSITION = 2;
const OUTRO = 3;
const END = 4.5;
const RECAP = 3;

type Rect = { x: number; y: number; w: number; h: number; radius: number };
/**
 * Where the map shows in the video. `from` is the corner of the rendered map that is copied there,
 * which decides where the route and the hiker land. `overview` and `day` are camera paddings for the
 * 360x640 map container; only their sum matters, as it sets how far out the camera zooms.
 */
const FRAME_AREAS: Record<Frame, { rect: Rect; from: { x: number; y: number }; overview: [number, number]; day: [number, number] }> = {
  full: { rect: { x: 0, y: 0, w: WIDTH, h: HEIGHT, radius: 0 }, from: { x: 0, y: 0 }, overview: [190, 200], day: [190, 250] },
  split: { rect: { x: 0, y: 0, w: WIDTH, h: 1190, radius: 0 }, from: { x: 0, y: 110 }, overview: [300, 142], day: [300, 142] },
  card: { rect: { x: 60, y: 630, w: 960, h: 560, radius: 40 }, from: { x: 60, y: 680 }, overview: [240, 240], day: [240, 240] },
};

export type Settings = {
  kicker: string;
  title: string;
  motto: string;
  place: string;
  lang: "th" | "en";
};

/** Area covered by a text group in the last drawn frame. */
export type Box = {
  id: string;
  group: Group;
  /** how far the group was actually moved from its designed place */
  offset: { x: number; y: number };
  /** hidden or empty, so nothing is drawn there */
  blank: boolean;
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type Camera = { lng: number; lat: number; zoom: number; bearing: number; pitch: number };

type Scene =
  | { kind: "intro" | "outro" | "end"; start: number; len: number }
  | { kind: "fly" | "day" | "recap"; start: number; len: number; day: number };

export function createMap(container: HTMLElement) {
  maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
  return new maplibregl.Map({
    container,
    interactive: false,
    attributionControl: false,
    fadeDuration: 0,
    maxPitch: 75,
    pixelRatio: WIDTH / container.clientWidth,
    canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
    center: [100, 15],
    zoom: 5,
    style: {
      version: 8,
      sources: {
        ...Object.fromEntries(
          MAP_STYLES.map((s) => [
            s.id,
            { type: "raster" as const, tiles: [s.tiles], tileSize: 192, maxzoom: s.maxzoom },
          ]),
        ),
        dem: {
          type: "raster-dem",
          tiles: ["https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"],
          encoding: "terrarium",
          tileSize: 256,
          maxzoom: 13,
        },
        route: { type: "geojson", data: empty() },
        walked: { type: "geojson", data: empty() },
      },
      layers: [
        // a hidden layer loads no tiles
        ...MAP_STYLES.map((s) => ({
          id: s.id,
          type: "raster" as const,
          source: s.id,
          layout: { visibility: s.id === "satellite" ? ("visible" as const) : ("none" as const) },
        })),
        {
          id: "route",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#ffffff", "line-opacity": 0.75, "line-width": 2 },
        },
        {
          id: "walked-casing",
          type: "line",
          source: "walked",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#ffffff", "line-width": 6 },
        },
        {
          id: "walked",
          type: "line",
          source: "walked",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ACTIVE, "line-width": 3.5 },
        },
      ],
      terrain: { source: "dem", exaggeration: 1.3 },
    },
  });
}

/** Tilted north-up view that shows every point, `bottom` leaves room for text. */
function fitCamera(map: maplibregl.Map, points: Point[], [top, bottom]: [number, number]): Camera {
  const bounds = new maplibregl.LngLatBounds();
  points.forEach((p) => bounds.extend([p.lon, p.lat]));
  // padding is in CSS pixels of the 360x640 map container
  const fit = map.cameraForBounds(bounds, { padding: { top, bottom, left: 30, right: 30 } });
  const center = bounds.getCenter();
  return { lng: center.lng, lat: center.lat, zoom: (fit?.zoom ?? 11) - 0.1, bearing: 0, pitch: 45 };
}

function empty(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

function line(points: Point[]): GeoJSON.Feature {
  const parts: number[][][] = [[]];
  for (const p of points) {
    if (p.start && parts[parts.length - 1].length) parts.push([]);
    parts[parts.length - 1].push([p.lon, p.lat]);
  }
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "MultiLineString", coordinates: parts.filter((part) => part.length > 1) },
  };
}

/** Time spent recording, leaving out the gaps between files. */
function recorded(points: Point[]) {
  let total = 0;
  let first: number | null = null;
  points.forEach((p, i) => {
    if (p.start || i === 0) first = null;
    first ??= p.time;
    const ends = i === points.length - 1 || points[i + 1].start;
    if (ends && first !== null && p.time !== null && p.time > first) total += p.time - first;
  });
  return total;
}

/** Climb between neighbouring points, not counting the jump between two recordings. */
const climbed = (points: Point[]) =>
  points.reduce((s, p, i) => (i && !p.start ? s + Math.max(0, p.ele - points[i - 1].ele) : s), 0);

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixAngle = (a: number, b: number, t: number) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

function mixCamera(a: Camera, b: Camera, t: number): Camera {
  return {
    lng: mix(a.lng, b.lng, t),
    lat: mix(a.lat, b.lat, t),
    zoom: mix(a.zoom, b.zoom, t),
    bearing: mixAngle(a.bearing, b.bearing, t),
    pitch: mix(a.pitch, b.pitch, t),
  };
}

function indexAt(points: Point[], dist: number) {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].dist < dist) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Mean position of the trail around `dist`, so the camera does not shake. */
function around(points: Point[], dist: number, radius: number) {
  let lat = 0;
  let lon = 0;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const p = points[indexAt(points, dist + radius * ((2 * i) / (n - 1) - 1))];
    lat += p.lat;
    lon += p.lon;
  }
  return { lat: lat / n, lon: lon / n };
}

function chaseCamera(day: Day, dist: number): Camera {
  const radius = Math.max(250, day.distance * 0.06);
  const here = around(day.points, dist, 250);
  const back = around(day.points, dist - radius * 2, radius * 2);
  const ahead = around(day.points, dist + radius * 2, radius * 2);
  const bearing =
    (Math.atan2((ahead.lon - back.lon) * Math.cos((here.lat * Math.PI) / 180), ahead.lat - back.lat) * 180) /
    Math.PI;
  return { lng: here.lon, lat: here.lat, zoom: 13.6, bearing, pitch: 50 };
}

export class Flyover {
  readonly duration: number;
  /** can change at any time, the next draw uses it */
  layout: Layout = DEFAULT_LAYOUT;
  boxes: Box[] = [];

  /** Applies the look. After a new map style, call seek and wait for `settled` before drawing. */
  setLayout(layout: Layout) {
    this.layout = layout;
    if (layout.frame !== this.frame) {
      this.frame = layout.frame;
      const area = FRAME_AREAS[layout.frame];
      this.overview = fitCamera(this.map, this.days.flatMap((d) => d.points), area.overview);
      this.dayViews = this.days.map((d) => fitCamera(this.map, d.points, area.day));
    }
    if (layout.style !== this.style) {
      this.style = layout.style;
      for (const s of MAP_STYLES) {
        this.map.setLayoutProperty(s.id, "visibility", s.id === layout.style ? "visible" : "none");
      }
      this.map.setPaintProperty("route", "line-color", MAP_STYLES.find((s) => s.id === layout.style)!.route);
    }
  }
  private scenes: Scene[] = [];
  private overview!: Camera;
  private dayViews!: Camera[];
  private frame?: Frame;
  private style?: MapStyle;

  constructor(
    private map: maplibregl.Map,
    private days: Day[],
    private settings: Settings,
  ) {
    const budget = Math.min(38, 10 * days.length);
    const weights = days.map((d) => Math.sqrt(d.distance));
    const sum = weights.reduce((a, b) => a + b, 0);
    let at = 0;
    const push = (scene: Record<string, unknown> & { len: number }) => {
      this.scenes.push({ ...scene, start: at } as Scene);
      at += scene.len;
    };
    push({ kind: "intro", len: INTRO });
    days.forEach((_, day) => {
      push({ kind: "fly", day, len: days.length > 6 ? 1 : TRANSITION });
      push({ kind: "day", day, len: Math.max(3, (budget * weights[day]) / sum) });
      push({ kind: "recap", day, len: RECAP });
    });
    push({ kind: "outro", len: OUTRO });
    push({ kind: "end", len: END });
    this.duration = at;

    this.setLayout(DEFAULT_LAYOUT);

    this.source("route").setData({
      type: "FeatureCollection",
      features: days.map((d) => line(d.points)),
    });
  }

  private source(id: string) {
    return this.map.getSource(id) as maplibregl.GeoJSONSource;
  }

  private sceneAt(t: number) {
    const scene = this.scenes.findLast((s) => t >= s.start) ?? this.scenes[0];
    return { scene, u: clamp((t - scene.start) / scene.len) };
  }

  /** New wording or language, the next draw uses it. */
  setSettings(settings: Settings) {
    this.settings = settings;
  }

  /** A moment where the text group is on screen. */
  timeFor(group: Group) {
    const kind =
      group === "motto" ? "end" : group === "date" || group === "heading" || group === "highlight" || group === "stats" ? "day" : "intro";
    const scene = this.scenes.find((s) => s.kind === kind)!;
    return scene.start + Math.min(1, scene.len / 2);
  }

  /** Moves the camera and trail to time `t` (seconds). */
  seek(t: number) {
    const { scene, u } = this.sceneAt(t);
    let camera = this.overview;
    let full = 0; // number of finished days
    let partial: Point[] = [];
    if (scene.kind === "fly") {
      full = scene.day;
      const from = scene.day === 0 ? this.overview : this.dayViews[scene.day - 1];
      camera = mixCamera(from, chaseCamera(this.days[scene.day], 0), ease(u));
    } else if (scene.kind === "day") {
      full = scene.day;
      const day = this.days[scene.day];
      const dist = day.distance * u;
      camera = chaseCamera(day, dist);
      partial = day.points.slice(0, indexAt(day.points, dist) + 1);
    } else if (scene.kind === "recap") {
      full = scene.day + 1;
      const day = this.days[scene.day];
      camera = mixCamera(chaseCamera(day, day.distance), this.dayViews[scene.day], ease(clamp(u * 2.5)));
    } else if (scene.kind === "outro") {
      full = this.days.length;
      camera = mixCamera(this.dayViews[this.days.length - 1], this.overview, ease(u));
    } else if (scene.kind === "end") {
      full = this.days.length;
      camera = { ...this.overview, bearing: 8 * ease(u) };
    } else {
      full = this.days.length; // intro shows the whole route
    }
    const features = this.days.slice(0, full).map((d) => line(d.points));
    if (partial.length > 1) features.push(line(partial));
    // gone when the map was just removed to build a new one, a queued frame may still arrive
    const walked = this.source("walked") as maplibregl.GeoJSONSource | undefined;
    if (!walked) return;
    walked.setData({ type: "FeatureCollection", features });
    this.map.jumpTo({
      center: [camera.lng, camera.lat],
      zoom: camera.zoom,
      bearing: camera.bearing,
      pitch: camera.pitch,
    });
  }

  /** Resolves once every tile for the current view has been drawn. */
  settled(timeout = 10000) {
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.map.off("idle", done);
        resolve();
      };
      const timer = setTimeout(done, timeout);
      this.map.on("idle", done);
      this.map.triggerRepaint();
    });
  }

  /** Composites the map and the text onto the output canvas. */
  draw(ctx: CanvasRenderingContext2D, t: number) {
    const { scene, u } = this.sceneAt(t);
    const { lang, kicker, title, motto, place } = this.settings;
    const th = lang === "th";
    const { rect, from } = FRAME_AREAS[this.layout.frame];
    // the map canvas may not be exactly video sized, so convert the source rectangle
    const source = this.map.getCanvas();
    const ratio = source.width / WIDTH;
    ctx.fillStyle = "#0b0b0c";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, rect.radius);
    ctx.clip();
    ctx.drawImage(
      source,
      from.x * ratio,
      from.y * ratio,
      rect.w * ratio,
      rect.h * ratio,
      rect.x,
      rect.y,
      rect.w,
      rect.h,
    );
    if (this.layout.frame !== "card") shade(ctx, 0, 720, 0.7, 0);
    if (this.layout.frame === "full") shade(ctx, 1150, HEIGHT, 0, 0.85);
    if (this.layout.frame === "split") shade(ctx, rect.h - 160, rect.h, 0, 1);
    ctx.restore();

    const screen =
      scene.kind === "intro" ? "intro" : scene.kind === "recap" ? "recap" : "day" in scene ? "day" : "end";
    this.boxes = [];

    // text is collected first, so a dragged group is kept inside the frame as a whole
    const queue: {
      group: Group | null; // null: fixed, cannot be hidden or moved
      value: string;
      x: number;
      y: number;
      size: number;
      font: string;
      alpha: number;
      color: string;
      maxWidth: number;
      half: number;
    }[] = [];
    const text = (
      group: Group | null,
      value: string,
      y: number,
      size: number,
      weight = 600,
      alpha = 1,
      x = WIDTH / 2,
      color = "#ffffff",
      maxWidth = WIDTH - 100,
    ) => {
      const font = `${weight} ${size}px "IBM Plex Sans Thai", sans-serif`;
      ctx.font = font;
      const half = value ? Math.min(ctx.measureText(value).width, maxWidth) / 2 : 250;
      queue.push({ group, value, x, y, size, font, alpha, color, maxWidth, half });
    };
    const clampTo = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));
    const paintText = () => {
      for (const item of queue) {
        const { group, value, x, y, size } = item;
        const blank = !value || (!!group && this.layout.hidden.includes(group));
        if (blank && !group) continue;
        const id = `${this.layout.frame}.${screen}.${group}`;
        let offset = { x: 0, y: 0 };
        const saved = group && this.layout.offsets[id];
        if (saved) {
          const all = queue.filter((q) => q.group === group);
          offset = {
            x: clampTo(saved.x, -Math.min(...all.map((q) => q.x - q.half)), WIDTH - Math.max(...all.map((q) => q.x + q.half))),
            y: clampTo(saved.y, -Math.min(...all.map((q) => q.y - q.size * 0.65)), HEIGHT - Math.max(...all.map((q) => q.y + q.size * 0.65))),
          };
        }
        const cx = x + offset.x;
        const cy = y + offset.y;
        if (!blank) {
          ctx.save();
          ctx.globalAlpha = item.alpha;
          ctx.font = item.font;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.shadowColor = "rgba(0,0,0,0.6)";
          ctx.shadowBlur = 16;
          ctx.fillStyle = item.color;
          ctx.fillText(value, cx, cy, item.maxWidth);
          ctx.restore();
        }
        if (!group) continue;
        const box = {
          id,
          group,
          offset,
          blank,
          left: cx - item.half,
          top: cy - size * 0.65,
          right: cx + item.half,
          bottom: cy + size * 0.65,
        };
        const same = this.boxes.find((b) => b.id === id);
        if (same) {
          same.blank &&= blank;
          same.left = Math.min(same.left, box.left);
          same.top = Math.min(same.top, box.top);
          same.right = Math.max(same.right, box.right);
          same.bottom = Math.max(same.bottom, box.bottom);
        } else this.boxes.push(box);
      }
    };
    const fade = Math.min(1, (u * scene.len) / 0.5);
    const km = (m: number) => `${(m / 1000).toFixed(1)} ${th ? "กม." : "km"}`;
    const metres = (m: number) => `${Math.round(m).toLocaleString("en-US")} ${th ? "ม." : "m"}`;
    const dayLabel = (i: number) => (th ? `วันที่ ${i + 1}` : `Day ${i + 1}`);
    const totalDistance = this.days.reduce((s, d) => s + d.distance, 0);
    const totalGain = this.days.reduce((s, d) => s + d.gain, 0);

    if (scene.kind === "intro") {
      text("kicker", kicker, 345, 46, 400);
      text("title", title, 500, 84, 700);
      const count = th ? `${this.days.length} วันในป่า` : `${this.days.length} ${this.days.length > 1 ? "days" : "day"} on the trail`;
      text("totals", `${count} · ${km(totalDistance)}`, 1420, 50);
      text("place", place, 1500, 38, 400, 0.85);
    } else if (scene.kind === "fly" || scene.kind === "day") {
      const day = this.days[scene.day];
      const a = scene.kind === "fly" ? fade : 1;
      if (day.date) {
        const date = new Intl.DateTimeFormat(th ? "th-TH" : "en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(day.date);
        text("date", date, 305, 36, 400, a);
      }
      text("heading", dayLabel(scene.day), 445, 104, 700, a);
      text("highlight", this.highlight(scene.day), 570, 40, 400, a);
      const progress = scene.kind === "day" ? u : 0;
      const i = indexAt(day.points, day.distance * progress);
      const gained = climbed(day.points.slice(0, i + 1));
      const rawGain = climbed(day.points);
      const stats = [
        [th ? "ระยะทาง" : "Distance", km(day.distance * progress)],
        [th ? "ไต่สะสม" : "Elev. gain", metres(rawGain ? (day.gain * gained) / rawGain : 0)],
        [th ? "ระดับความสูง" : "Altitude", metres(day.points[i].ele)],
      ];
      stats.forEach(([label, value], k) => {
        const x = 200 + k * 340;
        text("stats", label, 1336, 32, 400, 0.8, x, "#ffffff", 320);
        text("stats", value, 1410, 58, 700, 1, x, "#ffffff", 320);
      });
      const hiker = day.points[i];
      const scale = WIDTH / this.map.getContainer().clientWidth;
      const at = this.map.project([hiker.lon, hiker.lat]);
      ctx.save();
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(rect.x - from.x + at.x * scale, rect.y - from.y + at.y * scale, 16, 0, Math.PI * 2);
      ctx.fillStyle = ACTIVE;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.restore();
    } else if (scene.kind === "recap") {
      const day = this.days[scene.day];
      text("heading", th ? `สรุปวันที่ ${scene.day + 1}` : `Day ${scene.day + 1} summary`, 445, 92, 700, fade);
      text("highlight", this.highlight(scene.day), 570, 40, 400, fade);
      const minutes = Math.round(recorded(day.points) / 60000);
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      const stats = [
        [th ? "ระยะทาง" : "Distance", km(day.distance)],
        [th ? "ไต่สะสม" : "Elev. gain", metres(day.gain)],
        [th ? "จุดสูงสุด" : "Highest", metres(day.maxEle)],
        minutes
          ? [th ? "เวลารวม" : "Total time", th ? `${h} ชม. ${m} น.` : `${h}h ${m}m`]
          : [th ? "จุดต่ำสุด" : "Lowest", metres(day.minEle)],
      ];
      stats.forEach(([label, value], k) => {
        const x = k % 2 ? 790 : 290;
        const y = k < 2 ? 1240 : 1385;
        text("stats", label, y, 32, 400, 0.8 * fade, x, "#ffffff", 440);
        text("stats", value, y + 66, 58, 700, fade, x, "#ffffff", 440);
      });
    } else {
      const a = scene.kind === "outro" ? ease(u) : 1;
      text("title", title, 395, 76, 700, a);
      text("motto", motto, 510, 46, 400, a);
      const count = th ? `${this.days.length} วัน` : `${this.days.length} ${this.days.length > 1 ? "days" : "day"}`;
      const climb = th ? "ไต่" : "climb";
      const line = th
        ? `${km(totalDistance)} · ${climb} ${metres(totalGain)} · ${count}`
        : `${km(totalDistance)} · ${metres(totalGain)} ${climb} · ${count}`;
      text("totals", line, 1440, 46, 600, a);
    }
    text(null, `${MAP_STYLES.find((s) => s.id === this.layout.style)!.credit} · Terrain: Mapzen`, 1530, 22, 400, 0.6);
    const owner = this.days.find((d) => d.credit)?.credit;
    if (owner) text(null, `Route © ${owner}`, 1562, 22, 400, 0.6);
    paintText();
  }

  private highlight(i: number) {
    const th = this.settings.lang === "th";
    const day = this.days[i];
    const n = (v: number) => Math.round(v).toLocaleString("en-US");
    const km = (day.distance / 1000).toFixed(1);
    if (this.days.length > 1) {
      if (day.distance === Math.max(...this.days.map((d) => d.distance)))
        return th ? `วันที่ไกลที่สุด ${km} กม.` : `Longest day: ${km} km`;
      if (day.maxEle === Math.max(...this.days.map((d) => d.maxEle)))
        return th ? `ขึ้นถึงจุดสูงสุด ${n(day.maxEle)} ม.` : `Highest point: ${n(day.maxEle)} m`;
    }
    return th ? `ออกเดิน ${km} กม. ไต่ ${n(day.gain)} ม.` : `${km} km, ${n(day.gain)} m of climbing`;
  }
}

function shade(ctx: CanvasRenderingContext2D, y0: number, y1: number, a0: number, a1: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, `rgba(0,0,0,${a0})`);
  g.addColorStop(1, `rgba(0,0,0,${a1})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, WIDTH, y1 - y0);
}
