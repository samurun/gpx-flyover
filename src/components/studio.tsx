"use client";

import {
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Route,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Flyover, Settings } from "@/lib/flyover";
import { parseFit, parseGpx, type Day } from "@/lib/gpx";
import { unzipTracks } from "@/lib/zip";

const FIELDS = [
  ["kicker", "ชื่อรอง", "เส้นทางเดินป่าระยะไกล"],
  ["title", "ชื่อหลัก", "ชื่อทริปของคุณ"],
  ["motto", "คำขวัญปิดท้าย", "เดินป่าอย่างยั่งยืน"],
  ["place", "สถานที่", "อำเภอ จังหวัด"],
] as const;

/** An invented route in public/sample, so visitors can try the app without their own files. */
const SAMPLE_FILES = ["day-1.gpx", "day-2.gpx"];
const SAMPLE_TEXT = {
  kicker: "เส้นทางสมมติสำหรับทดลอง",
  title: "ทริปตัวอย่าง",
  motto: "เดินป่าอย่างยั่งยืน",
  place: "ภูกระดึง จังหวัดเลย",
};

type Source = { name: string; data: ArrayBuffer };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function Studio() {
  const [days, setDays] = useState<Day[]>([]);
  const [settings, setSettings] = useState<Settings>({
    kicker: "",
    title: "",
    motto: "",
    place: "",
    lang: "th",
  });
  const [error, setError] = useState("");
  const [ready, setReady] = useState<Flyover | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [video, setVideo] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const abort = useRef<AbortController | null>(null);

  async function load(read: () => Promise<Source[]>, sample = false) {
    setReading(true);
    setError("");
    try {
      const parsed = (await read()).map(({ name, data }) =>
        /\.fit$/i.test(name) ? parseFit(data, name) : parseGpx(new TextDecoder().decode(data), name),
      );
      parsed.sort((a, b) => (a.date ?? 0) - (b.date ?? 0) || a.name.localeCompare(b.name));
      fillText(sample);
      setDays(parsed);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }

  /** The sample fills empty fields; its text is taken out again when real files are loaded. */
  function fillText(sample: boolean) {
    let changed = false;
    for (const [name] of FIELDS) {
      const input = form.current!.elements.namedItem(name) as HTMLInputElement;
      const next = sample ? input.value || SAMPLE_TEXT[name] : input.value === SAMPLE_TEXT[name] ? "" : input.value;
      changed ||= next !== input.value;
      input.value = next;
    }
    if (changed) setSettings(Object.fromEntries(new FormData(form.current!)) as unknown as Settings);
  }

  function loadFiles(files: FileList | null) {
    if (!files?.length) return;
    const picked = Array.from(files);
    return load(async () => {
      const sources = await Promise.all(
        picked.map(async (f) => {
          if (!/\.zip$/i.test(f.name)) return [{ name: f.name, data: await f.arrayBuffer() }];
          const entries = await unzipTracks(f);
          if (!entries.length) throw new Error(`${f.name}: ไม่พบไฟล์ GPX หรือ FIT ใน zip`);
          return entries;
        }),
      );
      return sources.flat();
    });
  }

  function loadSample() {
    return load(
      () =>
        Promise.all(
          SAMPLE_FILES.map(async (name) => {
            const res = await fetch(`/sample/${name}`);
            if (!res.ok) throw new Error("โหลดเส้นทางตัวอย่างไม่สำเร็จ");
            return { name, data: await res.arrayBuffer() };
          }),
        ),
      true,
    );
  }

  function move(from: number, to: number) {
    const next = [...days];
    [next[from], next[to]] = [next[to], next[from]];
    setDays(next);
  }

  // (re)build the scene when the route or the text changes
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
      setTime(0);
      setReady(new Flyover(map, days, settings));
    })().catch((e) => setError((e as Error).message));
    return () => {
      cancelled = true;
      abort.current?.abort();
      remove();
    };
  }, [days, settings]);

  const show = useCallback(
    async (flyover: Flyover, t: number) => {
      flyover.seek(t);
      await flyover.settled(1500);
      const ctx = canvas.current?.getContext("2d");
      if (ctx) flyover.draw(ctx, t);
    },
    [],
  );

  useEffect(() => {
    if (ready && !playing && progress === null) void show(ready, time);
  }, [ready, time, playing, progress, show]);

  // live preview
  useEffect(() => {
    if (!ready || !playing) return;
    let frame = 0;
    const from = time >= ready.duration ? 0 : time;
    const began = performance.now();
    const tick = (now: number) => {
      const t = Math.min(ready.duration, from + (now - began) / 1000);
      ready.seek(t);
      const ctx = canvas.current?.getContext("2d");
      if (ctx) ready.draw(ctx, t);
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
    setError("");
    setProgress(0);
    abort.current = new AbortController();
    try {
      const { exportMp4 } = await import("@/lib/export");
      const blob = await exportMp4(ready, canvas.current, setProgress, abort.current.signal);
      if (blob) setVideo(URL.createObjectURL(blob));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProgress(null);
    }
  }

  const busy = progress !== null;

  const total = days.reduce((sum, d) => sum + d.distance, 0);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      <header className="mb-8 flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
          <Route aria-hidden className="size-6" />
        </span>
        <div>
          <h1 className="text-2xl font-bold leading-tight">GPX Flyover</h1>
          <p className="text-sm text-muted-foreground">เปลี่ยนเส้นทางเดินป่าเป็นวิดีโอ 3D แนวตั้งสำหรับ Story</p>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[1fr_340px] lg:grid-cols-[1fr_400px] lg:gap-8">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>1. ไฟล์เส้นทาง</h2>
              </CardTitle>
              <p className="text-sm text-muted-foreground">1 ไฟล์ = 1 วัน เรียงตามวันที่ให้อัตโนมัติ</p>
            </CardHeader>
            <CardContent className="space-y-4">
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
                  {reading ? "กำลังอ่านไฟล์…" : days.length ? "เลือกไฟล์ชุดใหม่" : "ลากไฟล์มาวาง หรือกดเพื่อเลือก"}
                </span>
                <span className="text-xs text-muted-foreground">รองรับ .gpx .fit และ .zip เลือกได้หลายไฟล์</span>
                <input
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

              {!days.length && (
                <Button variant="outline" className="h-11 w-full" disabled={reading} onClick={loadSample}>
                  <Play aria-hidden />
                  ยังไม่มีไฟล์? ลองด้วยเส้นทางตัวอย่าง
                </Button>
              )}

              {error && (
                <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
                  {error}
                </p>
              )}

              {days.length > 0 && (
                <>
                  <ol className="divide-y rounded-lg border">
                    {days.map((d, i) => (
                      <li key={d.name + i} className="flex items-center gap-3 p-2 pl-3">
                        <span className="grid w-10 shrink-0 text-center">
                          <span className="text-xs text-muted-foreground">วันที่</span>
                          <span className="text-lg font-bold leading-tight">{i + 1}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap gap-x-2 text-sm font-semibold tabular-nums">
                            <span className="whitespace-nowrap">{(d.distance / 1000).toFixed(1)} กม.</span>
                            <span className="whitespace-nowrap">ไต่ {Math.round(d.gain).toLocaleString("en-US")} ม.</span>
                          </span>
                          <span className="block truncate text-xs text-muted-foreground" title={d.name}>
                            {d.name}
                          </span>
                        </span>
                        {days.length > 1 && (
                          <span className="flex shrink-0 gap-2">
                            <Button
                              variant="outline"
                              className="size-11"
                              aria-label={`เลื่อนวันที่ ${i + 1} ขึ้น`}
                              disabled={busy || i === 0}
                              onClick={() => move(i, i - 1)}
                            >
                              <ArrowUp aria-hidden />
                            </Button>
                            <Button
                              variant="outline"
                              className="size-11"
                              aria-label={`เลื่อนวันที่ ${i + 1} ลง`}
                              disabled={busy || i === days.length - 1}
                              onClick={() => move(i, i + 1)}
                            >
                              <ArrowDown aria-hidden />
                            </Button>
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                  <p className="text-right text-sm text-muted-foreground tabular-nums">
                    รวม {days.length} วัน · {(total / 1000).toFixed(1)} กม.
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>2. ข้อความในวิดีโอ</h2>
              </CardTitle>
              <p className="text-sm text-muted-foreground">เว้นว่างได้ ช่องที่ว่างจะไม่แสดง</p>
            </CardHeader>
            <CardContent>
              <form
                ref={form}
                className="grid gap-4 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  setSettings(Object.fromEntries(data) as unknown as Settings);
                }}
              >
                {FIELDS.map(([name, label, placeholder]) => (
                  <div key={name} className="space-y-2">
                    <Label htmlFor={name}>{label}</Label>
                    <Input id={name} name={name} placeholder={placeholder} disabled={busy} className="h-11" />
                  </div>
                ))}
                <div className="space-y-2">
                  <Label htmlFor="lang">ภาษาบนวิดีโอ</Label>
                  <Select
                    name="lang"
                    defaultValue="th"
                    disabled={busy}
                    onValueChange={(lang: Settings["lang"]) => {
                      // apply at once, together with whatever is typed in the other fields
                      const data = Object.fromEntries(new FormData(form.current!)) as unknown as Settings;
                      setSettings({ ...data, lang });
                    }}
                  >
                    <SelectTrigger id="lang" className="w-full text-sm data-[size=default]:h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="th" className="min-h-11 text-sm">
                        ไทย
                      </SelectItem>
                      <SelectItem value="en" className="min-h-11 text-sm">
                        English
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" variant="secondary" className="h-11 self-end" disabled={busy}>
                  ใช้ข้อความนี้
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <section
          aria-label="พรีวิววิดีโอ"
          className={
            expanded
              ? "fixed inset-0 z-50 flex h-dvh flex-col justify-center gap-3 bg-black p-3"
              : "space-y-3 md:sticky md:top-6"
          }
        >
          <div
            className={`relative w-full overflow-hidden rounded-2xl border bg-card ${expanded ? (busy ? "mx-auto aspect-[9/16] max-w-[calc((100dvh-11rem)*9/16)] shrink-0" : "mx-auto aspect-[9/16] max-w-[calc((100dvh-5rem)*9/16)] shrink-0") : "mx-auto aspect-[9/16] max-w-[400px] md:max-w-[min(400px,calc((100dvh-13rem)*9/16))]"}`}
          >
            {/* the map renders off screen; the canvas shows map + text */}
            <div ref={mapBox} className="!absolute left-0 top-0 h-[640px] w-[360px] opacity-0" />
            <canvas ref={canvas} width={1080} height={1920} className="relative h-full w-full object-contain" />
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
                {days.length ? "กำลังโหลดแผนที่…" : "อัปโหลดไฟล์เส้นทางเพื่อดูพรีวิว"}
              </div>
            )}
          </div>

          {ready && (
            <div className="mx-auto w-full max-w-[400px] space-y-3">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  className="size-11 shrink-0"
                  aria-label={playing ? "หยุด" : "เล่นตัวอย่าง"}
                  disabled={busy}
                  onClick={() => setPlaying((p) => !p)}
                >
                  {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
                </Button>
                <input
                  type="range"
                  aria-label="ตำแหน่งในวิดีโอ"
                  aria-valuetext={`${clock(time)} จาก ${clock(ready.duration)}`}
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
                  className="size-11 shrink-0"
                  aria-label={expanded ? "ปิดจอใหญ่ (Esc)" : "ดูเต็มจอ"}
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
                  <Progress value={progress * 100} aria-label="ความคืบหน้าการสร้างวิดีโอ" />
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                      กำลังสร้าง <span className="tabular-nums">{Math.round(progress * 100)}%</span> · เปิดแท็บนี้ค้างไว้
                    </p>
                    <Button variant="outline" className="h-11" onClick={() => abort.current?.abort()}>
                      <X aria-hidden />
                      ยกเลิก
                    </Button>
                  </div>
                </div>
              ) : expanded ? null : (
                <>
                  {video && (
                    <Button asChild className="h-12 w-full text-base">
                      <a href={video} download="flyover.mp4">
                        <Download aria-hidden />
                        ดาวน์โหลดวิดีโอ
                      </a>
                    </Button>
                  )}
                  <Button variant={video ? "outline" : "default"} className="h-12 w-full text-base" onClick={render}>
                    <Film aria-hidden />
                    {video ? "สร้างวิดีโออีกครั้ง" : "สร้างวิดีโอ MP4"}
                  </Button>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      <footer className="mt-10 border-t pt-4 text-center text-sm text-muted-foreground">
        สร้างโดย Run ·{" "}
        <a
          href="https://github.com/samurun"
          target="_blank"
          rel="noreferrer"
          className="inline-block py-3 underline underline-offset-4 hover:text-foreground"
        >
          GitHub
        </a>
      </footer>
    </main>
  );
}
