// Minimal FIT reader: only the positions in "record" messages of an activity file.

export type FitPoint = { lat: number; lon: number; ele: number | null; time: number | null };

const RECORD = 20;
const FIT_EPOCH = 631065600; // 1989-12-31T00:00:00Z in unix seconds

type Definition = {
  global: number;
  little: boolean;
  fields: { num: number; size: number }[];
  extra: number; // bytes of developer fields
};

export function readFit(buffer: ArrayBuffer): FitPoint[] {
  const view = new DataView(buffer);
  if (buffer.byteLength < 14 || String.fromCharCode(...new Uint8Array(buffer, 8, 4)) !== ".FIT") {
    throw new Error("not a FIT file");
  }
  let at = view.getUint8(0);
  const end = Math.min(buffer.byteLength, at + view.getUint32(4, true));
  const definitions: Definition[] = [];
  const points: FitPoint[] = [];
  let lastTime = 0;

  while (at < end) {
    const header = view.getUint8(at++);
    const compressed = (header & 0x80) !== 0;

    if (!compressed && header & 0x40) {
      const little = view.getUint8(at + 1) === 0;
      const count = view.getUint8(at + 4);
      const def: Definition = { global: view.getUint16(at + 2, little), little, fields: [], extra: 0 };
      at += 5;
      for (let i = 0; i < count; i++, at += 3) {
        def.fields.push({ num: view.getUint8(at), size: view.getUint8(at + 1) });
      }
      if (header & 0x20) {
        const developer = view.getUint8(at++);
        for (let i = 0; i < developer; i++, at += 3) def.extra += view.getUint8(at + 1);
      }
      definitions[header & 0x0f] = def;
      continue;
    }

    const def = definitions[compressed ? (header >> 5) & 3 : header & 0x0f];
    if (!def) throw new Error("broken FIT file");
    const values: Record<number, number> = {};
    for (const { num, size } of def.fields) {
      if (size === 4) {
        const signed = num === 0 || num === 1;
        values[num] = signed ? view.getInt32(at, def.little) : view.getUint32(at, def.little);
      } else if (size === 2) values[num] = view.getUint16(at, def.little);
      at += size;
    }
    at += def.extra;

    if (compressed) {
      const offset = header & 0x1f;
      lastTime += (offset - (lastTime & 0x1f) + 32) % 32;
    } else if (values[253] !== undefined) lastTime = values[253];

    if (def.global !== RECORD) continue;
    const { 0: lat, 1: lon, 2: altitude, 78: enhanced } = values;
    // the largest value of each type means "no data"
    if (lat === undefined || lon === undefined || lat === 0x7fffffff || lon === 0x7fffffff) continue;
    const raw =
      enhanced !== undefined && enhanced !== 0xffffffff
        ? enhanced
        : altitude !== undefined && altitude !== 0xffff
          ? altitude
          : null;
    points.push({
      lat: (lat * 180) / 2 ** 31,
      lon: (lon * 180) / 2 ** 31,
      ele: raw === null ? null : raw / 5 - 500,
      time: lastTime ? (lastTime + FIT_EPOCH) * 1000 : null,
    });
  }
  return points;
}
