import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from "mediabunny";
import { FPS, HEIGHT, WIDTH, type Flyover } from "./flyover";

/** Renders frame by frame, so a slow machine takes longer but never drops frames. */
export async function exportMp4(
  flyover: Flyover,
  canvas: HTMLCanvasElement,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
) {
  const bitrate = 16_000_000;
  if (!(await canEncodeVideo("avc", { width: WIDTH, height: HEIGHT, bitrate }))) {
    throw new Error("เบราว์เซอร์นี้สร้าง MP4 (H.264) ไม่ได้ ให้ลอง Chrome บนคอมพิวเตอร์");
  }
  const ctx = canvas.getContext("2d")!;
  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: "avc", bitrate });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  const frames = Math.ceil(flyover.duration * FPS);
  for (let i = 0; i < frames; i++) {
    if (signal.aborted) {
      await output.cancel();
      return null;
    }
    const t = i / FPS;
    flyover.seek(t);
    await flyover.settled();
    flyover.draw(ctx, t);
    await source.add(t, 1 / FPS);
    onProgress((i + 1) / frames);
  }
  await output.finalize();
  return new Blob([output.target.buffer!], { type: "video/mp4" });
}
