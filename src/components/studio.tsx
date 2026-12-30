"use client";

import {
  CircleHelp,
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Upload,
  X,
} from "lucide-react";
import { Tabs } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { AppLogo } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import type { Box, Flyover, Settings } from "@/lib/flyover";
import { addTracks, mergeDay, mergeWithPrevious, splitFile, type Groups } from "@/lib/days";
import { parseFit, parseGpx } from "@/lib/gpx";
import { describeError, readLang, subscribeLang, TEXT, UserError, writeLang, type Lang } from "@/lib/i18n";
import { DEFAULT_LAYOUT, GROUPS, readLayout, subscribeLayout, writeLayout, type Group, type Offset } from "@/lib/layout";
import { FRAMES, MAP_STYLES } from "@/lib/look";
import { track } from "@/lib/stats";
import { unzipTracks } from "@/lib/zip";

// screenshots in public/guide, by app and step index: [file, width, height]
const SHOTS: Record<string, Record<number, [string, number, number]>> = {
  Strava: { 4: ["strava-map", 350, 46], 5: ["strava-menu", 324, 176] },
  Garmin: { 4: ["garmin-menu", 204, 294] },
};
const FIELDS = ["kicker", "title", "motto", "place"] as const;

/** Text that comes from the route files, so it has a toggle but no input. */
const ROUTE_GROUPS = GROUPS.filter((group) => !FIELDS.some((name) => name === group));

/** A route along OpenStreetMap paths in public/sample, with made-up dates, so visitors can try the app without their own files. */
const SAMPLE_FILES = ["day-1.gpx", "day-2.gpx"];

type Source = { name: string; data: ArrayBuffer };

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A stable id per loaded file, so a day card keeps its identity while it moves. */
const ids = new WeakMap<object, number>();
let lastId = 0;
function idOf(track: object) {
  if (!ids.has(track)) ids.set(track, ++lastId);
  return ids.get(track)!;
}

const SWITCH =
  "relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-[#d2d2d7] outline-offset-2 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform checked:bg-[#34c759] checked:after:translate-x-4 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
const PILL = "h-12 rounded-full px-6 text-base";
const LINK = "h-11 px-2 text-sm text-[#0066cc]";

function Step({
  n,
  label,
  title,
  sub,
  children,
}: {
  n: number;
  label: string;
  title: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`step-${n}`} className="rounded-[28px] bg-card p-5 sm:p-8">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <h2 id={`step-${n}`} className="text-[28px] font-semibold leading-tight">
        {title}
      </h2>
      <p className="mb-5 mt-1 text-muted-foreground">{sub}</p>
      {children}
    </section>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function Studio() {
  const [groups, setGroups] = useState<Groups>([]);
  const days = useMemo(() => groups.map(mergeDay), [groups]);
  const editor = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const guide = useRef<HTMLDialogElement>(null);
  const hero = useRef<HTMLVideoElement>(null);
  /** holds the previous look on top of the preview while the next one loads */
  const veil = useRef<HTMLCanvasElement>(null);
  const [heroPlaying, setHeroPlaying] = useState(false);
  const lang = useSyncExternalStore(subscribeLang, readLang, (): Lang => "th");
  const t = TEXT[lang];
  const [words, setWords] = useState({ kicker: "", title: "", motto: "", place: "" });
  /** the video is in the same language as the interface */
  const settings: Settings = useMemo(() => ({ ...words, lang }), [words, lang]);
  const [error, setError] = useState<Error | null>(null);
  const [ready, setReady] = useState<Flyover | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [video, setVideo] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const busy = progress !== null;
  const form = useRef<HTMLFormElement>(null);
  /** fields still holding the sample's text, only those are translated or cleared */
  const fromSample = useRef(new Set<(typeof FIELDS)[number]>());
  const [renderError, setRenderError] = useState<Error | null>(null);
  /** day cards animate in when loaded, not again when they are moved */
  const [rearranged, setRearranged] = useState(false);
  const mapBox = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const abort = useRef<AbortController | null>(null);
  const layout = useSyncExternalStore(subscribeLayout, readLayout, () => DEFAULT_LAYOUT);
  const drag = useRef<{ box: Box; from: Offset; offset: Offset } | null>(null);
  const [moving, setMoving] = useState(false);
  const [focus, setFocus] = useState<Group | null>(null);
  /** text areas of the frame on screen */
  const [boxes, setBoxes] = useState<Box[]>([]);

  const paint = useCallback((flyover: Flyover, t: number) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    flyover.draw(ctx, t);
    setBoxes(flyover.boxes);
  }, []);

  async function load(read: () => Promise<Source[]>, { sample = false, add = false } = {}) {
    setReading(true);
    setError(null);
    try {
      const parsed = (await read()).map(({ name, data }) =>
        /\.fit$/i.test(name) ? parseFit(data, name) : parseGpx(new TextDecoder().decode(data), name),
      );
      fillText(sample);
      setRearranged(false);
      // the latest days, they may have been rearranged while the files were read
      setGroups((current) => addTracks(add ? current : [], parsed));
      if (!add) requestAnimationFrame(() => editor.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" }));
    } catch (e) {
      setError(e as Error);
    } finally {
      setReading(false);
    }
  }

  /** The sample fills empty fields; its text is taken out again when real files are loaded. */
  function fillText(sample: boolean) {
    let changed = false;
    // not `t`: the language may have changed while the files were read
    const words = TEXT[readLang()].sample;
    for (const name of FIELDS) {
      const input = field(name);
      if (sample ? input.value !== "" : !fromSample.current.has(name)) continue;
      input.value = sample ? words[name] : "";
      if (sample) fromSample.current.add(name);
      else fromSample.current.delete(name);
      changed = true;
    }
    if (changed) applyText();
  }

  const field = (name: (typeof FIELDS)[number]) => form.current!.elements.namedItem(name) as HTMLInputElement;

  function applyText() {
    setVideo("");
    setWords(Object.fromEntries(new FormData(form.current!)) as typeof words);
  }

  function switchLang(next: Lang) {
    // sample text is translated; anything the visitor typed stays
    let changed = false;
    for (const name of FIELDS) {
      if (!fromSample.current.has(name)) continue;
      field(name).value = TEXT[next].sample[name];
      changed = true;
    }
    if (changed) applyText();
    setVideo("");
    writeLang(next);
  }

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function loadFiles(files: FileList | null, add = false) {
    if (!files?.length) return;
    const picked = Array.from(files);
    return load(async () => {
      const sources = await Promise.all(
        picked.map(async (f) => {
          if (!/\.zip$/i.test(f.name)) return [{ name: f.name, data: await f.arrayBuffer() }];
          const entries = await unzipTracks(f);
          if (!entries.length) throw new UserError("zipEmpty", f.name);
          return entries;
        }),
      );
      return sources.flat();
    }, { add });
  }

  function loadSample() {
    return load(
      () =>
        Promise.all(
          SAMPLE_FILES.map(async (name) => {
            const res = await fetch(`/sample/${name}`);
            if (!res.ok) throw new UserError("sample");
            return { name, data: await res.arrayBuffer() };
          }),
        ),
      { sample: true },
    );
  }

  /** Moves, merges and splits glide into place where the browser supports view transitions. */
  function rearrange(next: Groups) {
    const apply = () => {
      setRearranged(true);
      setGroups(next);
    };
    if (!document.startViewTransition || reducedMotion()) return apply();
    document.startViewTransition(() => flushSync(apply));
  }

  function move(from: number, to: number) {
    const next = [...groups];
    [next[from], next[to]] = [next[to], next[from]];
    rearrange(next);
  }

  function holdPreview() {
    const from = canvas.current;
    const to = veil.current;
    if (!ready || !from || !to) return;
    to.getContext("2d")!.drawImage(from, 0, 0);
    to.style.transition = "none";
    to.style.opacity = "1";
  }

  function revealPreview() {
    if (!veil.current) return;
    veil.current.style.transition = "opacity var(--duration-very-slow) var(--ease-smooth-out)";
    veil.current.style.opacity = "0";
  }

  useEffect(() => {
    // a browser may refuse to autoplay, then the poster and the play button remain
    if (!reducedMotion()) hero.current?.play().catch(() => {});
  }, []);

  // (re)build the scene when the route changes
  useEffect(() => {
    if (!days.length || !mapBox.current) return;
    let cancelled = false;
    let remove = () => {};
    setReady(null);
    setPlaying(false);
    setVideo("");
    (async () => {
      const { createMap, Flyover } = await import("@/lib/flyover");
      await Promise.all(
        ["400", "600", "700"].map((w) => document.fonts.load(`${w} 40px "IBM Plex Sans Thai"`, "กa")),
      );
      if (cancelled) return;
      const map = createMap(mapBox.current!);
      remove = () => map.remove();
      map.on("error", (e) => console.warn(e.error));
      await map.once("load");
      if (cancelled) return;
      const flyover = new Flyover(map, days, settings);
      flyover.setLayout(readLayout());
      setTime(0);
      setReady(flyover);
    })().catch((e) => setError(e as Error));
    return () => {
      cancelled = true;
      abort.current?.abort();
      remove();
    };
    // settings only seed the scene, later changes are applied by the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const show = useCallback(
    async (flyover: Flyover, t: number) => {
      flyover.seek(t);
      await flyover.settled(1500);
      paint(flyover, t);
    },
    [paint],
  );

  useEffect(() => {
    if (ready && !playing && progress === null) void show(ready, time);
  }, [ready, time, playing, progress, show]);

  // a new map style or layout moves the camera and may need tiles
  useEffect(() => {
    if (!ready || busy) return;
    ready.setLayout(readLayout());
    if (playing) revealPreview();
    else void show(ready, time).then(revealPreview);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, layout.style, layout.frame]);

  // text changes only need a redraw
  useEffect(() => {
    if (!ready) return;
    ready.setLayout(layout);
    paint(ready, time);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, layout.hidden, layout.offsets]);

  // new wording or language is only a redraw, so a playing preview carries on
  useEffect(() => {
    if (!ready) return;
    ready.setSettings(settings);
    paint(ready, time);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, settings]);

  /** Pointer position in video pixels and the text group under it, if any. */
  const hit = useCallback(
    (clientX: number, clientY: number) => {
      const el = canvas.current!;
      const rect = el.getBoundingClientRect();
      const scale = Math.min(rect.width / el.width, rect.height / el.height);
      const x = (clientX - rect.left - (rect.width - el.width * scale) / 2) / scale;
      const y = (clientY - rect.top - (rect.height - el.height * scale) / 2) / scale;
      const pad = 24; // easier to grab with a finger
      const box = ready?.boxes.find(
        (b) => !b.blank && x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad,
      );
      return { x, y, box };
    },
    [ready],
  );

  // a touch that starts on text drags it, anywhere else still scrolls the page
  useEffect(() => {
    const el = canvas.current;
    if (!el || busy) return;
    const hold = (e: TouchEvent) => {
      if (hit(e.touches[0].clientX, e.touches[0].clientY).box) e.preventDefault();
    };
    el.addEventListener("touchstart", hold, { passive: false });
    return () => el.removeEventListener("touchstart", hold);
  }, [hit, busy]);

  function grab(e: React.PointerEvent<HTMLCanvasElement>) {
    if (busy || e.button !== 0) return;
    const { x, y, box } = hit(e.clientX, e.clientY);
    if (!box) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setPlaying(false);
    setMoving(true);
    setVideo("");
    drag.current = { box, from: { x, y }, offset: box.offset };
  }

  function dragTo(e: React.PointerEvent<HTMLCanvasElement>) {
    if (busy) return;
    const { x, y, box } = hit(e.clientX, e.clientY);
    if (!drag.current) {
      e.currentTarget.style.cursor = box ? "grab" : "";
      return;
    }
    e.currentTarget.style.cursor = "grabbing";
    const { box: start, from, offset } = drag.current;
    const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));
    // keep the whole group inside the frame
    let dx = clamp(x - from.x, -start.left, e.currentTarget.width - start.right);
    const dy = clamp(y - from.y, -start.top, e.currentTarget.height - start.bottom);
    if (Math.abs(offset.x + dx) < 24) dx = -offset.x; // snap back to the centre line
    writeLayout({ ...layout, offsets: { ...layout.offsets, [start.id]: { x: offset.x + dx, y: offset.y + dy } } });
  }

  function release() {
    drag.current = null;
    setMoving(false);
  }

  /** Outlines the group on the preview, moving to a scene that has it. */
  function point(group: Group) {
    setFocus(group);
    if (!ready || busy || boxes.some((b) => b.group === group)) return;
    setPlaying(false);
    setTime(ready.timeFor(group));
  }

  function toggle(group: Group) {
    return (
      <input
        type="checkbox"
        role="switch"
        className={SWITCH}
        aria-label={t.show(t.groups[group])}
        disabled={busy}
        checked={!layout.hidden.includes(group)}
        onFocus={() => point(group)}
        onBlur={() => setFocus(null)}
        onChange={(e) => {
          setVideo("");
          const rest = layout.hidden.filter((g) => g !== group);
          writeLayout({ ...layout, hidden: e.target.checked ? rest : [...rest, group] });
        }}
      />
    );
  }

  function choices(
    title: string,
    key: "style" | "frame",
    items: ReadonlyArray<readonly [string, string]>,
  ) {
    return (
      <fieldset disabled={busy}>
        <legend className="mb-3 font-semibold">{title}</legend>
        <div className="flex flex-wrap gap-4">
          {items.map(([id, label]) => (
            <label key={id} className="flex cursor-pointer flex-col items-center gap-2 text-sm has-checked:font-semibold">
              <input
                type="radio"
                name={key}
                className="peer sr-only"
                checked={layout[key] === id}
                onChange={() => {
                  setVideo("");
                  holdPreview();
                  writeLayout({ ...layout, [key]: id });
                }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/looks/${id}.jpg`}
                alt=""
                width={96}
                height={170}
                className="h-[170px] w-24 rounded-2xl bg-black object-cover ring-1 ring-border transition-[box-shadow,scale] duration-200 hover:scale-[1.03] peer-checked:ring-[3px] peer-checked:ring-ring peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  // live preview
  useEffect(() => {
    if (!ready || !playing) return;
    let frame = 0;
    const from = time >= ready.duration ? 0 : time;
    const began = performance.now();
    const tick = (now: number) => {
      const t = Math.min(ready.duration, from + (now - began) / 1000);
      ready.seek(t);
      paint(ready, t);
      setTime(t);
      if (t < ready.duration) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, playing]);

  useEffect(() => {
    if (!expanded) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    window.addEventListener("keydown", close);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", close);
      document.body.style.overflow = "";
    };
  }, [expanded]);

  async function render() {
    if (!ready || !canvas.current) return;
    setPlaying(false);
    setRenderError(null);
    setProgress(0);
    abort.current = new AbortController();
    try {
      const { exportMp4 } = await import("@/lib/export");
      const blob = await exportMp4(ready, canvas.current, setProgress, abort.current.signal);
      if (blob) {
        setVideo(URL.createObjectURL(blob));
        track("export");
      }
    } catch (e) {
      setRenderError(e as Error);
    } finally {
      setProgress(null);
    }
  }

  const total = days.reduce((sum, d) => sum + d.distance, 0);

  return (
    <>
      <header className="border-b bg-[#fbfbfd]">
        <nav aria-label={t.nav} className="mx-auto flex h-13 max-w-5xl items-center justify-between px-6">
          <span className="font-semibold">GPX Flyover</span>
          <div className="flex items-center gap-4">
            <div role="group" aria-label={t.language} className="relative flex rounded-full bg-secondary p-0.5 text-sm">
              <span
                aria-hidden
                className={`absolute inset-y-0.5 left-0.5 w-14 rounded-full bg-background shadow-sm transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${lang === "en" ? "translate-x-14" : ""}`}
              />
              {(["th", "en"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  lang={id}
                  aria-pressed={lang === id}
                  disabled={busy}
                  onClick={() => switchLang(id)}
                  className="relative min-h-9 w-14 cursor-pointer rounded-full transition-colors aria-pressed:font-semibold"
                >
                  {id === "th" ? "ไทย" : "EN"}
                </button>
              ))}
            </div>
            <a href="https://github.com/samurun" target="_blank" rel="noreferrer" className="py-3 text-sm">
              GitHub
            </a>
          </div>
        </nav>
      </header>

      <div className="relative isolate overflow-hidden bg-black px-6 py-28 text-center text-white sm:py-40">
        {/* the poster stands in until the clip plays, and stays for visitors who ask for less motion */}
        <video
          ref={hero}
          aria-hidden
          muted
          loop
          playsInline
          preload="none"
          poster="/hero/poster.jpg"
          src="/hero/flyover.mp4"
          onPlay={() => setHeroPlaying(true)}
          onPause={() => setHeroPlaying(false)}
          className="absolute inset-0 -z-20 size-full object-cover"
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-black/45" />
        <h1 className="rise text-4xl font-bold leading-tight drop-shadow-lg sm:text-6xl sm:leading-tight">
          {t.headline[0]}
          <br />
          {t.headline[1]}
        </h1>
        <p
          className="rise mx-auto mt-5 max-w-xl text-lg text-white/90 drop-shadow sm:text-[22px]"
          style={{ "--i": 1 } as React.CSSProperties}
        >{t.intro}</p>
        <div className="rise mt-8 flex flex-wrap justify-center gap-3" style={{ "--i": 2 } as React.CSSProperties}>
          <Button className={PILL} disabled={busy || reading} onClick={() => picker.current?.click()}>
            {t.chooseRoute}
          </Button>
          <Button
            variant="outline"
            className={`${PILL} border-white bg-white/90 text-[#1d1d1f] hover:bg-white`}
            disabled={busy || reading}
            onClick={loadSample}
          >
            {t.trySample}
          </Button>
        </div>
        <button
          type="button"
          aria-label={heroPlaying ? t.pause : t.play}
          onClick={() => (heroPlaying ? hero.current?.pause() : void hero.current?.play())}
          className="absolute bottom-2 left-2 grid size-11 cursor-pointer place-items-center rounded-full bg-black/50 hover:bg-black/70"
        >
          {heroPlaying ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
        </button>
        <p className="absolute bottom-2 right-3 max-w-[70%] text-right text-[11px] text-white/70">
          Imagery © Esri, Maxar, Earthstar Geographics · Route © OpenStreetMap contributors
        </p>
      </div>

      <div
        ref={editor}
        className="mx-auto flex max-w-5xl flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8 lg:px-6 lg:py-20"
      >
        <main className="order-2 min-w-0 space-y-6 px-4 py-6 lg:order-1 lg:p-0">
          <Step n={1} label={t.step(1)} title={t.routeTitle} sub={t.routeSub}>
            <div className="space-y-4">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (!busy) void loadFiles(e.dataTransfer.files);
                }}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 text-center transition-colors duration-200 hover:border-ring hover:bg-accent/50 has-focus-visible:border-ring has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 has-disabled:pointer-events-none has-disabled:opacity-50 ${days.length ? "py-4" : "py-10"} ${dragging ? "border-ring bg-accent" : "border-input"}`}
              >
                {reading ? (
                  <LoaderCircle aria-hidden className="size-6 animate-spin text-ring" />
                ) : (
                  <Upload aria-hidden className="size-6 text-ring" />
                )}
                <span className="font-semibold">
                  {reading ? t.reading : days.length ? t.replace : t.drop}
                </span>
                <span className="text-xs text-muted-foreground">{t.formats}</span>
                <input
                  ref={picker}
                  type="file"
                  accept=".gpx,.fit,.zip"
                  multiple
                  className="sr-only"
                  disabled={busy || reading}
                  onChange={async (e) => {
                    const input = e.currentTarget;
                    await loadFiles(input.files);
                    input.value = ""; // so the same files can be picked again
                  }}
                />
              </label>

              <Button variant="ghost" className={LINK} onClick={() => guide.current?.showModal()}>
                <CircleHelp aria-hidden />
                {t.guideOpen}
              </Button>
              <dialog
                ref={guide}
                aria-labelledby="guide-title"
                // a click on the backdrop lands on the dialog itself, not on its content
                onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
                className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-background text-foreground backdrop:bg-black/60"
              >
                <div className="space-y-4 p-5 text-sm">
                  <h3 id="guide-title" className="text-lg font-semibold">
                    {t.guideTitle}
                  </h3>
                  <Tabs.Root defaultValue={t.guide[0][0]}>
                    <Tabs.List aria-label={t.guideTitle} className="flex rounded-full bg-secondary p-0.5">
                      {t.guide.map(([app]) => (
                        <Tabs.Trigger
                          key={app}
                          value={app}
                          className="flex min-h-9 flex-auto cursor-pointer items-center whitespace-nowrap px-2 justify-center gap-1.5 rounded-full transition-colors data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:shadow-sm"
                        >
                          <AppLogo app={app} />
                          {app}
                        </Tabs.Trigger>
                      ))}
                    </Tabs.List>
                    {t.guide.map(([app, steps]) => (
                      <Tabs.Content key={app} value={app} className="pt-3">
                        <ol className="list-decimal space-y-2 pl-5">
                          {steps.map((step, i) => {
                            const shot = SHOTS[app]?.[i];
                            return (
                              <li key={step}>
                                {step}
                                {shot && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={`/guide/${shot[0]}.png`}
                                    alt=""
                                    width={shot[1]}
                                    height={shot[2]}
                                    loading="lazy"
                                    className="mt-2 h-auto max-w-full rounded-lg border"
                                  />
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      </Tabs.Content>
                    ))}
                  </Tabs.Root>
                  <div className="space-y-2 border-t pt-4">
                    <p className="font-semibold">{t.guideNextTitle}</p>
                    <ol className="list-decimal space-y-2 pl-5">
                      {t.guideNext.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                  <Button className="w-full" onClick={() => guide.current?.close()}>
                    {t.close}
                  </Button>
                </div>
              </dialog>

              {error && (
                <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  {describeError(error, lang)}
                </p>
              )}

              {groups.length > 0 && (
                <>
                  <ol className="space-y-3">
                    {groups.map((files, i) => (
                      <li
                        key={idOf(files[0])}
                        style={{ viewTransitionName: `day-${idOf(files[0])}`, "--i": i } as React.CSSProperties}
                        className={`rounded-2xl bg-background px-4 py-2 ${rearranged ? "" : "rise"}`}
                      >
                        <div className="flex flex-wrap items-center gap-x-3">
                          <span className="text-lg font-semibold">{t.day(i + 1)}</span>
                          <span className="whitespace-nowrap text-sm tabular-nums">
                            {t.km(days[i].distance)} · {t.climb(days[i].gain)}
                          </span>
                          <span className="ml-auto flex items-center gap-1">
                            {i > 0 && (
                              <Button
                                variant="ghost"
                                className={LINK}
                                disabled={busy}
                                onClick={() => rearrange(mergeWithPrevious(groups, i))}
                              >
                                {t.mergePrevious}
                              </Button>
                            )}
                            {groups.length > 1 && (
                              <>
                                <Button
                                  variant="ghost"
                                  className="size-11"
                                  aria-label={t.moveUp(i + 1)}
                                  disabled={busy || i === 0}
                                  onClick={() => move(i, i - 1)}
                                >
                                  <ArrowUp aria-hidden />
                                </Button>
                                <Button
                                  variant="ghost"
                                  className="size-11"
                                  aria-label={t.moveDown(i + 1)}
                                  disabled={busy || i === groups.length - 1}
                                  onClick={() => move(i, i + 1)}
                                >
                                  <ArrowDown aria-hidden />
                                </Button>
                              </>
                            )}
                          </span>
                        </div>
                        <ul>
                          {files.map((f, k) => (
                            <li key={f.name + k} className="flex min-h-11 items-center gap-3 border-t text-sm">
                              <span className="min-w-0 truncate" title={f.name}>
                                {f.name}
                              </span>
                              <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                                {t.km(f.distance)}
                              </span>
                              {files.length > 1 && (
                                <Button
                                  variant="ghost"
                                  className={`${LINK} ml-auto`}
                                  aria-label={t.splitFile(f.name)}
                                  disabled={busy}
                                  onClick={() => rearrange(splitFile(groups, i, k))}
                                >
                                  {t.split}
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ol>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button asChild variant="outline" className="h-11 cursor-pointer rounded-full px-5">
                      <label>
                        {t.addFiles}
                        <input
                          type="file"
                          accept=".gpx,.fit,.zip"
                          multiple
                          className="sr-only"
                          disabled={busy || reading}
                          onChange={async (e) => {
                            const input = e.currentTarget;
                            await loadFiles(input.files, true);
                            input.value = "";
                          }}
                        />
                      </label>
                    </Button>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {t.total(days.length, t.km(total))}
                    </p>
                  </div>
                </>
              )}
            </div>
          </Step>

          <Step n={2} label={t.step(2)} title={t.lookTitle} sub={t.lookSub}>
            <div className="space-y-7">
              {choices(t.mapStyle, "style", MAP_STYLES.map((m) => [m.id, t.styles[m.id]] as const))}
              {choices(t.videoLayout, "frame", FRAMES.map((id) => [id, t.frames[id]] as const))}
            </div>
          </Step>

          <Step n={3} label={t.step(3)} title={t.textTitle} sub={t.textSub}>
              <form
                ref={form}
                className="grid gap-4 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault(); // text applies as it is typed, Enter must not reload the page
                }}
              >
                {FIELDS.map((name) => (
                  <div key={name}>
                    <div className="mb-2 flex min-h-8 items-center justify-between gap-2">
                      <Label htmlFor={name}>{t.groups[name]}</Label>
                      {toggle(name)}
                    </div>
                    <Input
                      id={name}
                      name={name}
                      placeholder={t.placeholders[name]}
                      disabled={busy}
                      className="h-12 rounded-xl bg-background text-base"
                      onFocus={() => point(name)}
                      onBlur={() => setFocus(null)}
                      onChange={() => {
                        fromSample.current.delete(name); // now it is the visitor's own text
                        applyText();
                      }}
                    />
                  </div>
                ))}
              </form>

          </Step>

          <Step n={4} label={t.step(4)} title={t.dataTitle} sub={t.dataSub}>
            <div className="divide-y">
              {ROUTE_GROUPS.map((group) => (
                <label key={group} className="flex min-h-13 cursor-pointer items-center justify-between gap-3">
                  {t.groups[group]}
                  {toggle(group)}
                </label>
              ))}
            </div>
            <Button
              variant="outline"
              className="mt-4 h-11 rounded-full px-5"
              disabled={busy || !Object.keys(layout.offsets).length}
              onClick={() => {
                setVideo("");
                writeLayout({ ...layout, offsets: {} });
              }}
            >
              {t.resetText}
            </Button>
          </Step>
        </main>

        {/* on phones the preview sticks to the top and the controls follow the steps */}
        <aside
          aria-label={t.preview}
          className={
            expanded
              ? "fixed inset-0 z-50 flex h-dvh flex-col justify-center gap-3 bg-black p-3"
              : "contents lg:sticky lg:top-6 lg:order-2 lg:block lg:space-y-4"
          }
        >
          <div className={expanded ? "contents" : `order-1 bg-black py-3 lg:bg-transparent lg:p-0 ${ready ? "sticky top-0 z-40 lg:static" : ""}`}>
          <div
            className={`relative w-full overflow-hidden bg-black ${
              expanded
                ? `mx-auto aspect-[9/16] shrink-0 rounded-2xl ${busy ? "max-w-[calc((100dvh-11rem)*9/16)]" : "max-w-[calc((100dvh-5rem)*9/16)]"}`
                : "mx-auto aspect-[9/16] max-w-[min(340px,calc(42dvh*9/16))] rounded-3xl lg:max-w-[min(340px,calc((100dvh-13rem)*9/16))]"
            }`}
          >
            {/* the map renders off screen; the canvas shows map + text */}
            <div ref={mapBox} className="!absolute left-0 top-0 h-[640px] w-[360px] opacity-0" />
            <canvas
              ref={canvas}
              width={1080}
              height={1920}
              className="relative h-full w-full select-none object-contain"
              onPointerDown={grab}
              onPointerMove={dragTo}
              onPointerUp={release}
              onPointerCancel={release}
              onLostPointerCapture={release}
            />
            <canvas
              ref={veil}
              aria-hidden
              width={1080}
              height={1920}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-0"
            />
            {focus &&
              ready &&
              boxes
                .filter((b) => b.group === focus)
                .map((b) => (
                  <div
                    key={b.id}
                    aria-hidden
                    className={`pointer-events-none absolute rounded-md outline-2 outline-offset-4 outline-amber-300 ${b.blank ? "outline-dashed" : "outline"}`}
                    style={{
                      left: `${(b.left / 1080) * 100}%`,
                      top: `${(b.top / 1920) * 100}%`,
                      width: `${((b.right - b.left) / 1080) * 100}%`,
                      height: `${((b.bottom - b.top) / 1920) * 100}%`,
                    }}
                  />
                ))}
            {/* guides live outside the canvas so they never end up in the video */}
            {moving && (
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/50" />
                {/* Story apps cover the top and bottom of the screen with their own controls */}
                <div className="absolute inset-x-0 top-0 h-[13%] border-b border-dashed border-amber-300/80 bg-amber-300/10" />
                <div className="absolute inset-x-0 bottom-0 h-[17.7%] border-t border-dashed border-amber-300/80 bg-amber-300/10" />
              </div>
            )}
            {!ready && (
              <div
                role="status"
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground"
              >
                {days.length ? (
                  <LoaderCircle aria-hidden className="size-8 animate-spin text-ring" />
                ) : (
                  <Film aria-hidden className="size-8" />
                )}
                {days.length ? t.loadingMap : t.emptyPreview}
              </div>
            )}
          </div>

          </div>

          {ready && (
            <div
              className={`mx-auto w-full max-w-[400px] space-y-3 ${expanded ? "" : "order-3 px-4 pb-6 lg:px-0 lg:pb-0"}`}
            >
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="size-11 shrink-0 bg-background text-foreground"
                  aria-label={playing ? t.pause : t.play}
                  disabled={busy}
                  onClick={() => setPlaying((p) => !p)}
                >
                  {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
                </Button>
                <input
                  type="range"
                  aria-label={t.position}
                  aria-valuetext={t.timeOf(clock(time), clock(ready.duration))}
                  className="h-11 min-w-0 flex-1 accent-ring"
                  min={0}
                  max={ready.duration}
                  step={0.1}
                  value={time}
                  disabled={busy}
                  onChange={(e) => {
                    setPlaying(false);
                    setTime(Number(e.target.value));
                  }}
                />
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {clock(time)} / {clock(ready.duration)}
                </span>
                <Button
                  variant="outline"
                  className="size-11 shrink-0 bg-background text-foreground"
                  aria-label={expanded ? t.closeFullscreen : t.fullscreen}
                  onClick={() => {
                    setExpanded(!expanded);
                    if (!expanded && !busy) setPlaying(true);
                  }}
                >
                  {expanded ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
                </Button>
              </div>

              {busy ? (
                <div className="space-y-2">
                  <Progress value={progress * 100} aria-label={t.progress} />
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                      {t.rendering} <span className="tabular-nums">{Math.round(progress * 100)}%</span> · {t.keepOpen}
                    </p>
                    <Button variant="outline" className="h-11" onClick={() => abort.current?.abort()}>
                      <X aria-hidden />
                      {t.cancel}
                    </Button>
                  </div>
                </div>
              ) : expanded ? null : (
                <>
                  {renderError && (
                    <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                      {describeError(renderError, lang)}
                    </p>
                  )}
                  {video && (
                    <Button asChild className={`${PILL} w-full`}>
                      <a href={video} download="flyover.mp4">
                        <Download aria-hidden />
                        {t.download}
                      </a>
                    </Button>
                  )}
                  <Button variant={video ? "outline" : "default"} className={`${PILL} w-full`} onClick={render}>
                    <Film aria-hidden />
                    {video ? t.createAgain : t.create}
                  </Button>
                </>
              )}
            </div>
          )}
        </aside>
      </div>

      <footer className="bg-card p-6 text-center text-sm text-muted-foreground">
        <p>
          {t.sampleCredit}{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="text-[#0066cc] hover:underline">
            OpenStreetMap contributors
          </a>{" "}
          {t.sampleNote}
        </p>
        {t.madeBy}{" "}
        <a
          href="https://github.com/samurun"
          target="_blank"
          rel="noreferrer"
          className="inline-block py-3 text-[#0066cc] hover:underline"
        >
          samurun
        </a>
      </footer>
    </>
  );
}
