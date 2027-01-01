import { Rows, tileData, type TileJob } from '../sim/tiles.ts';
const maps = new Map<string, Rows>(), post = (m: unknown, t: Transferable[]) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t);
self.onmessage = (e: MessageEvent<{ n: number; tile?: TileJob; map?: { id: string; W: number; H: number; from: number; to: number } }>) => {
  const { n, tile, map } = e.data;
  if (tile) { const d = tileData(tile); post({ n, d }, [d.pos.buffer, d.nor.buffer, d.col.buffer, d.tex.buffer, d.ah.buffer, d.ad.buffer, d.p2.buffer, d.n2.buffer, d.c2.buffer]); }
  else if (map) { let r = maps.get(map.id); if (!r) maps.set(map.id, r = new Rows(map.id, map.W, map.H)); for (let j = map.from; j < map.to; j++) r.row(j); const d = r.px.slice(map.from * map.W * 4, map.to * map.W * 4); if (map.to >= map.H) maps.delete(map.id); post({ n, d }, [d.buffer]); }
};
