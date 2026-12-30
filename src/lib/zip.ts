// Minimal zip reader for GPX and FIT uploads: stored + deflate entries, no zip64 or encryption.

import { UserError } from "./i18n";

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;

export async function unzipTracks(file: Blob): Promise<{ name: string; data: ArrayBuffer }[]> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const bad = () => new UserError("zipBad");

  // the end record sits before an optional comment of at most 64 KiB
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== END_OF_DIRECTORY) end--;
  if (end < 0) throw bad();

  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries: { name: string; data: ArrayBuffer }[] = [];

  for (let i = 0; i < count; i++) {
    if (at + 46 > buffer.byteLength || view.getUint32(at, true) !== DIRECTORY_ENTRY) throw bad();
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const path = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);

    // skip folders, other files and macOS resource forks
    const name = path.slice(path.lastIndexOf("/") + 1);
    if (!/\.(gpx|fit)$/i.test(name) || name.startsWith("._") || path.startsWith("__MACOSX/")) continue;
    if (flags & 1) throw new UserError("zipPassword");
    if (method !== 0 && method !== 8) throw bad();

    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    let data = new Blob([new Uint8Array(buffer, start, size)]).stream();
    if (method === 8) data = data.pipeThrough(new DecompressionStream("deflate-raw"));
    entries.push({ name, data: await new Response(data).arrayBuffer() });
  }
  return entries;
}
