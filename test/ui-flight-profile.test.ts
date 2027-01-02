import test from 'node:test';
import assert from 'node:assert/strict';
import {altitudeTrace} from '../src/ui/trace.ts';

test('debrief has no invented profile or fabricated time span when data is missing',()=>{
 for(const samples of [[],[{t:1,h:5}],[{t:0,h:3},{t:0,h:2}],[{t:0,h:NaN},{t:1,h:12}],[{t:0,h:3},{t:2,h:2},{t:1,h:5}]]) assert.equal(altitudeTrace(samples),'');
});
test('recorder shows measured units, sampled dots, actual end points and a break over a telemetry gap',()=>{
 const s=altitudeTrace([{t:18,h:82},{t:19,h:37},{t:23,h:6},{t:24,h:4}]);
 assert.match(s,/6\.0 秒 · 4 筆 · 4–82 m/);assert.match(s,/起點 82 公尺，末點 4 公尺/);
 assert.equal((s.match(/<circle /g)||[]).length,4);
 const line=s.match(/<path d="([^"]*)" stroke="#e9bc76"/)?.[1];assert.ok(line);assert.equal((line.match(/M/g)||[]).length,2);assert.equal((line.match(/L/g)||[]).length,2);
});
test('flat ground trace stays finite and marks each measurement',()=>{
 const s=altitudeTrace([{t:0,h:0},{t:1,h:0}]);assert.doesNotMatch(s,/NaN|Infinity/);assert.match(s,/0–0 m/);assert.equal((s.match(/cy="44\.0"/g)||[]).length,2);
});
