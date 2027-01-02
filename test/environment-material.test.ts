import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';
import {microPixels,materialMicro,type SurfaceFamily} from '../src/render/textures.ts';
import {environmentFill} from '../src/render/environment.ts';
import {HOME_AIR,sunColor} from '../src/render/atmosphere.ts';
test('original micro surfaces are deterministic, linear, finite and distinct material families',()=>{
 const families:SurfaceFamily[]=['paint','metal','cast','foil','ceramic','fiber','solar','stone','ice','rubber'];const keys=new Set<string>();
 for(const f of families){const d=microPixels(f,32);assert.deepEqual(d,microPixels(f,32));assert.equal(d.normal.length,32*32*4);assert.equal(d.rough.length,d.normal.length);
  for(let i=0;i<d.normal.length;i+=4){assert.ok(d.normal[i+2]>=128&&d.normal[i+3]===255);assert.ok(d.rough[i]>=89&&d.rough[i+3]===255);assert.equal(d.rough[i],d.rough[i+1]);assert.equal(d.rough[i],d.rough[i+2]);}
  keys.add(Buffer.from(d.normal).toString('hex'));
 }
 assert.equal(keys.size,families.length);
});
test('shared micro texture mipmaps wrap seamlessly, non-color data and stable cache identity',()=>{
 const a=materialMicro('stone',.85),b=materialMicro('stone',.85);assert.equal(a,b);assert.equal(a.normal.width,128);
 for(const t of [a.normal,a.rough]){assert.equal(t.colorSpace,T.NoColorSpace);assert.equal(t.wrapS,T.RepeatWrapping);assert.equal(t.wrapT,T.RepeatWrapping);assert.equal(t.generateMipmaps,true);assert.equal(t.minFilter,T.LinearMipmapLinearFilter);assert.ok(t.repeat.x>1);}
});
test('indirect light separates marine daylight, twilight, vacuum, and keeps direct sun transmission physical',()=>{
 const noon=environmentFill({home:true,alt:0,sunCos:1,day:1,air:1,thick:1,hasAtmosphere:true}),dusk=environmentFill({home:true,alt:0,sunCos:0,day:.24,air:1,thick:1,hasAtmosphere:true}),night=environmentFill({home:true,alt:0,sunCos:-1,day:0,air:1,thick:1,hasAtmosphere:true}),voidNight=environmentFill({home:false,alt:0,sunCos:-1,day:0,air:0,thick:0,hasAtmosphere:false});
 assert.ok(noon.sky[2]>noon.sky[0]);assert.ok(noon.ground[0]>noon.ground[2]);assert.ok(noon.intensity>dusk.intensity&&dusk.intensity>night.intensity&&night.intensity>0);
 assert.equal(voidNight.twilight,0);assert.equal(voidNight.lowLight,1);assert.ok(voidNight.sky[2]<night.sky[2]);const high=environmentFill({home:false,alt:20000,sunCos:-1,day:0,air:0,thick:0,hasAtmosphere:false});assert.ok(high.lowLight<.001&&high.intensity<voidNight.intensity);assert.equal(environmentFill({home:false,alt:0,sunCos:.5,day:1,air:0,thick:0,hasAtmosphere:false}).lowLight,0);assert.equal(night.lowLight,0);assert.ok(HOME_AIR.AMB.every(n=>n>0&&n<.2));
 const a=sunColor(0,1),b=sunColor(0,0),dark=sunColor(0,-1);assert.ok(a[0]>b[0]&&b[0]>dark[0]);assert.ok(b[0]>b[2]);
 for(const e of [noon,dusk,night,voidNight])assert.ok([...e.sky,...e.ground,e.intensity,e.environment,e.twilight].every(Number.isFinite));
});

