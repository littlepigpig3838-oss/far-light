import fs from 'node:fs'; import { PARTS } from '../src/sim/parts.ts'; import { MAKERS } from '../src/sim/makers.ts';
const [m, only] = process.argv.slice(2), P = PARTS.filter(p => p.maker === m && (!only || only.split(',').includes(p.id)));
fs.writeFileSync(`../far-light-models/briefs/${only ? m + '2' : m}.json`, JSON.stringify({ maker: MAKERS[m], parts: P.map(p => ({ id: p.id, name: p.name, desc: p.desc, h: p.h, r0: p.r0, r1: p.r1, depth: p.depth, side: !!p.side, roll: p.roll, moves: p.roll ? ['strut', 'steer', 'spin'] : [] })) }, null, 1));
