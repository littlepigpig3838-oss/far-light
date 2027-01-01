/**
 * 原創配樂，全部即時合成。
 * 一個樂句固定十一拍、每分鐘六十拍，剛好十一秒，和劇情裡那盞燈亮一次的時間相同。
 * 主題只有一個：海邊用鋼琴唱，燈塔用音樂盒唱，每顆星球換成自己的調式唱。
 */
type N = [beat: number, note: number, len: number, vel?: number];
interface Part { ch: [beat: number, len: number, bass: number, notes: number[]][]; mel?: N[]; mel2?: N[]; arp?: number; pulse?: number; drum?: number; mute?: boolean }
interface Track { v: number; bpm: number; lead: Inst; arp?: Inst; pad: number; bright: number; parts: Part[]; /** 從第幾句開始循環 */ loop: number; wet: number }
type Inst = 'piano' | 'bell' | 'pluck' | 'bow' | 'glass';
export type Mood = 'none' | 'home' | 'work' | 'climb' | 'space' | 'tower' | 'war' | 'loss' | 'joy' | 'end' | `world:${string}`;
const BEATS = 11, mt = (s: string) => { const m = /^([A-G])(#|b?)(\d)$/.exec(s)!; return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }, ns = (s: string) => s.split(' ').map(mt), hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** 旋律寫法：「拍:音名:長度」 */ const M = (s: string, v = 1): N[] => s.split(' ').map(x => { const [b, n, l] = x.split(':'); return [+b, mt(n), +l, v]; });
/** 和弦寫法：每句三個和弦，4＋4＋3 拍 */ const C3 = (...c: [string, string][]): Part['ch'] => c.map(([b, n], i) => [i * 4, i === 2 ? 3 : 4, mt(b), ns(n)]);
const A = M('0:A4:1.5 1.5:D5:.5 2:E5:2 4:F#5:1 5:E5:1 6:D5:1 7:B4:1 8:A4:3'), A2 = M('0:A4:1.5 1.5:D5:.5 2:E5:2 4:A5:1.5 5.5:F#5:.5 6:E5:2 8:D5:3'), B = M('0:B4:1 1:D5:1 2:G5:2 4:E5:1.5 5.5:D5:.5 6:E5:2 8:F#5:3'), C = M('0:B4:1 1:D5:1 2:F#5:2 4:E5:2 6:C#5:1 7:B4:1 8:D5:3');
const cA = C3(['D2', 'A3 D4 E4 F#4'], ['B1', 'F#3 A3 D4'], ['G1', 'B3 D4 F#4']), cA2 = C3(['D2', 'A3 D4 F#4'], ['F#2', 'A3 C#4 E4'], ['G1', 'B3 D4 E4']), cB = C3(['E2', 'G3 B3 D4'], ['A1', 'A3 D4 E4'], ['F#2', 'A3 D4 F#4']), cC = C3(['G1', 'B3 D4 F#4'], ['A1', 'A3 C#4 E4'], ['D2', 'A3 D4 F#4']);
const up = (m: N[], k: number, v = 1): N[] => m.map(([b, n, l, w]) => [b, n + k, l, (w ?? 1) * v]);
const LOSS = [{ ch: C3(['B1', 'F#3 B3 D4'], ['G1', 'G3 B3 D4'], ['F#1', 'F#3 A3 C#4']), mel: M('0:F#4:1.5 1.5:B4:.5 2:C#5:2 4:D5:1 5:C#5:1 6:B4:2 8:A4:3', .8) }, { ch: C3(['E2', 'G3 B3 E4'], ['G1', 'G3 B3 D4'], ['A1', 'A3 D4 E4']), mel: M('0:G4:1 1:B4:1 2:E5:2 4:D5:2 6:B4:2 8:A4:3', .8) }];
const FIX: Record<string, Track> = {
  home: { v: .8, bpm: 60, lead: 'piano', arp: 'piano', pad: .5, bright: 900, wet: .4, loop: 1, parts: [{ ch: cA, arp: .3 }, { ch: cA, mel: A, arp: .3 }, { ch: cA2, mel: A2, arp: .3 }, { ch: cB, mel: B, arp: .35 }, { ch: cC, mel: C, arp: .3 }, { ch: cA, arp: .25 }, { ch: cC }] },
  work: { v: 1.3, bpm: 60, lead: 'pluck', arp: 'pluck', pad: .3, bright: 1100, wet: .28, loop: 0, parts: [{ ch: cC, arp: .55 }, { ch: cA2, arp: .55, mel: M('8:D5:1 9:E5:1 10:F#5:1', .7) }, { ch: cB, arp: .55 }, { ch: cC, arp: .55, mel: M('0:B4:1 1:D5:1 2:F#5:2', .7) }, { ch: cA, arp: .4 }, { ch: cB }] },
  climb: { v: .8, bpm: 60, lead: 'bow', pad: .6, bright: 1000, wet: .35, loop: 0, parts: [{ ch: cC, pulse: .5 }, { ch: cB, pulse: .6, mel: M('0:D4:4 4:E4:4 8:F#4:3', .6) }, { ch: cA2, pulse: .7, mel: M('0:F#4:4 4:A4:4 8:B4:3', .7) }] },
  space: { v: .7, bpm: 60, lead: 'glass', pad: .75, bright: 700, wet: .65, loop: 0, parts: [{ ch: cA }, { ch: cA, mel: M('0:A4:1.5 1.5:D5:.5 2:E5:6', .7) }, { ch: cB }, { ch: cC, mel: M('4:E5:2 6:C#5:1 7:B4:1 8:D5:3', .6) }, { ch: cA2 }, { ch: cA2, mute: true }] },
  tower: { v: 1, bpm: 60, lead: 'bell', pad: .35, bright: 600, wet: .7, loop: 1, parts: [{ ch: cA, mel: up(M('0:A4:4', .8), 12) }, { ch: cA, mel: up(A, 12, .7) }, { ch: cB, mel: up(B, 12, .7) }, { ch: cC, mel: up(C, 12, .7) }, { ch: cA }] },
  war: { v: .75, bpm: 60, lead: 'bow', pad: .7, bright: 420, wet: .5, loop: 0, parts: [{ ch: C3(['B1', 'F#3 B3 C#4'], ['B1', 'F#3 A3 D4'], ['G1', 'G3 B3 D4']), drum: .6, mel: M('0:B2:4 4:C#3:4 8:D3:3', .6) }, { ch: C3(['E2', 'G3 B3 E4'], ['F#1', 'F#3 B3 C#4'], ['F#1', 'F#3 A#3 C#4']), drum: .7, mel: M('0:E3:4 4:C#3:4 8:A#2:3', .6) }] },
  loss: { v: .8, bpm: 60, lead: 'piano', pad: .4, bright: 600, wet: .5, loop: 0, parts: LOSS },
  joy: { v: .66, bpm: 60, lead: 'bow', arp: 'piano', pad: .75, bright: 1500, wet: .4, loop: 0, parts: [{ ch: cC, mel: C, arp: .4, pulse: .5 }, { ch: cA2, mel: A2, arp: .45, pulse: .6, drum: .3 }, { ch: cB, mel: B, arp: .45, pulse: .6, drum: .35 }, { ch: cC, mel: C, mel2: up(C, -12, .6), arp: .45, pulse: .6, drum: .35 }] },
  end: { v: .72, bpm: 60, lead: 'bow', arp: 'piano', pad: .8, bright: 1600, wet: .5, loop: 1, parts: [{ ch: cA, mel2: A, arp: .3 }, { ch: cA2, mel: A2, mel2: A2, arp: .4 }, { ch: cB, mel: B, mel2: up(B, 12, .5), arp: .5, pulse: .5, drum: .3 }, { ch: cC, mel: C, mel2: up(C, 12, .5), arp: .5, pulse: .6, drum: .35 }] },
};
/** 調式（音階各音離主音幾個半音）、移調、音色。主題照音級改寫，所以每顆星球都是同一段旋律的另一張臉 */
const LYD = [0, 2, 4, 6, 7, 9, 11], MIX = [0, 2, 4, 5, 7, 9, 10], DOR = [0, 2, 3, 5, 7, 9, 10], AEO = [0, 2, 3, 5, 7, 8, 10], PHR = [0, 1, 3, 5, 7, 8, 10];
const WORLD: Record<string, [mode: number[], root: number, lead: Inst, bright: number]> = { near: [DOR, 50, 'glass', 500], 'hidden-1': [LYD, 52, 'bell', 600], ember: [PHR, 47, 'piano', 700], mist: [LYD, 48, 'bow', 450], rust: [MIX, 45, 'pluck', 900], skip: [DOR, 55, 'pluck', 900], ring: [LYD, 43, 'bow', 1100], rime: [LYD, 53, 'bell', 1000], glow: [PHR, 45, 'bow', 600], veil: [DOR, 48, 'piano', 700], deep: [AEO, 42, 'glass', 450], hoar: [AEO, 52, 'bell', 1000], lamp: [MIX, 50, 'piano', 500], salt: [MIX, 52, 'bell', 1100], plume: [LYD, 57, 'glass', 1200], comb: [DOR, 47, 'pluck', 700], glass: [PHR, 44, 'glass', 600], moss: [LYD, 50, 'glass', 800], herd: [LYD, 48, 'pluck', 1100], dusk: [AEO, 45, 'piano', 600], tide: [DOR, 43, 'bow', 800], reef: [MIX, 53, 'bell', 900] };
/** 主題的音級（主音是 0）：A D E F# E D B A → 4 7 8 9 8 7 5 4 */
const DEG: N[][] = [[[0, 4, 1.5], [1.5, 7, .5], [2, 8, 6]], [[4, 9, 1], [5, 8, 1], [6, 7, 1], [7, 5, 1], [8, 4, 3]], [[0, 5, 1], [1, 7, 1], [2, 10, 3], [8, 9, 3]]];
export function trackOf(m: Mood): Track | null {
  if (m === 'none') return null; if (!m.startsWith('world:')) return FIX[m]; const [mode, root, lead, bright] = WORLD[m.slice(6)] ?? WORLD.near, d = (k: number) => root + mode[(k % 7 + 7) % 7] + 12 * Math.floor(k / 7), ch = (...r: number[]): Part['ch'] => r.map((k, i) => [i * 4, i === 2 ? 3 : 4, d(k) - 12, [d(k + 4), d(k + 7), d(k + 8)]]), mel = (i: number): N[] => DEG[i].map(([b, k, l]) => [b, d(k) + (root < 46 ? 12 : 0), l, .65]);
  return { v: lead === 'bell' || lead === 'pluck' ? .92 : .76, bpm: 60, lead, pad: .7, bright, wet: .65, loop: 0, parts: [{ ch: ch(0, 0, 1) }, { ch: ch(0, 3, 0), mel: mel(0) }, { ch: ch(5, 3, 0), mel: mel(1) }, { ch: ch(0, 1, 0) }, { ch: ch(3, 5, 0), mel: mel(2) }, { ch: ch(0, 0, 0), mute: true }] };
}
const SCENE: Record<string, Mood> = { fail: 'loss', lift: 'joy', space: 'space', sat: 'joy', crew: 'joy', dock: 'joy', booster: 'joy', rover: 'joy', reuse: 'joy', ferry: 'joy', fields: 'home', night: 'space', supply: 'joy', shift: 'home', month: 'space', sail2: 'tower', sample: 'home', station: 'joy', lost: 'loss', wing: 'joy', rival: 'war', end: 'end' };
/** 過場的每一幕要配哪一段 */
export function filmMood(id: string, shot: string): Mood { if (shot === 'war' || shot === 'radar') return 'war'; if (shot.startsWith('tower')) return id === 'tower_lamp' ? 'end' : 'tower'; if (SCENE[id]) return SCENE[id]; if (shot === 'sea') return 'tower'; if (shot.includes(':')) return shot.endsWith(':home') ? 'space' : `world:${shot.split(':')[1]}`; return 'home'; }
interface Live { m: Mood; T: Track; g: GainNode; dry: GainNode; rev: GainNode; at: number; i: number }
export class Music {
  private bus: GainNode; private room: ConvolverNode; private duckG: GainNode; private live: Live | null = null; private wave: PeriodicWave; private hiss: AudioBuffer; private want: Mood = 'none'; private hold = 0;
  constructor(private c: BaseAudioContext, out: AudioNode) {
    const r = c.sampleRate, L = r * 3.4 | 0, ir = c.createBuffer(2, L, r); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < L; i++) { const t = i / L; lp += (Math.random() * 2 - 1 - lp) * (.55 - .45 * t); d[i] = lp * (1 - t) ** 2.6 * Math.min(1, i / (r * .012)); } }
    this.room = c.createConvolver(); this.room.buffer = ir; this.bus = c.createGain(); this.bus.gain.value = 1.05; this.duckG = c.createGain(); const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 5; this.room.connect(this.bus); this.bus.connect(this.duckG).connect(lim).connect(out);
    this.wave = c.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, .42, .2, .1, .05, .03, .015])); this.hiss = c.createBuffer(1, r, r); const h = this.hiss.getChannelData(0); for (let i = 0; i < r; i++) h[i] = Math.random() * 2 - 1;
  }
  /** 音量：0 關、.5 小、1 開；duck 是引擎轟鳴時壓低多少 */
  level(v: number, duck = 0) { this.duckG.gain.setTargetAtTime(v * (1 - .7 * duck), this.c.currentTime, .4); }
  /** 每幀呼叫。心情要穩定一下才換曲，免得在邊界上來回跳 */
  update(m: Mood, now = false) { const t = this.c.currentTime; if (m !== this.want) { this.want = m; this.hold = t; } if (m !== (this.live?.m ?? 'none') && (now || t - this.hold > .8)) this.cue(m); this.pump(t + 1.6); }
  cue(m: Mood) {
    const c = this.c, t = c.currentTime, o = this.live; if (o) { const now = o.g.gain.value; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(now, t); o.g.gain.setTargetAtTime(0, t, .9); setTimeout(() => { o.g.disconnect(); o.dry.disconnect(); o.rev.disconnect(); }, 7000); } this.live = null; const T = trackOf(m); if (!T) return;
    const g = c.createGain(), dry = c.createGain(), rev = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(T.v, t + 1.5); g.connect(dry).connect(this.bus); g.connect(rev).connect(this.room); rev.gain.value = T.wet; dry.gain.value = 1 - T.wet * .4; this.live = { m, T, g, dry, rev, at: t + .15, i: 0 };
  }
  /** 把這個時刻以前要開始的樂句都排進去 */
  pump(until: number) { const l = this.live; if (!l) return; const len = BEATS * 60 / l.T.bpm; if (l.at < this.c.currentTime - 1) l.at = this.c.currentTime + .1; while (l.at < until) { this.part(l, l.T.parts[l.i], l.at); l.at += len; if (++l.i >= l.T.parts.length) l.i = l.T.loop; } }
  private part(l: Live, p: Part, t0: number) {
    if (p.mute) return; const T = l.T, b = 60 / T.bpm;
    for (const [at, len, bass, notes] of p.ch) { const t = t0 + at * b, d = len * b; this.pad(l.g, t, notes, d, T.pad, T.bright); this.bass(l.g, t, bass, d, T.pad); if (p.arp && T.arp) { const N0 = notes.concat(notes[0] + 12), O = [0, 1, 2, 3, 2, 1]; for (let i = 0; i < len * 2; i++) this.play(T.arp, l.g, t + i * b / 2 + (i % 2) * .012, N0[O[i % 6] % N0.length], b * .9, p.arp * (i % 4 ? .62 : .9) * (.92 + .16 * Math.sin(i * 7.3 + at))); } }
    for (const [at, n, len, v] of p.mel ?? []) this.play(T.lead, l.g, t0 + at * b, n, len * b, v ?? 1); for (const [at, n, len, v] of p.mel2 ?? []) this.play('piano', l.g, t0 + at * b, n, len * b, (v ?? 1) * .8);
    if (p.pulse) for (let i = 0; i < BEATS * 2; i++) this.play('pluck', l.g, t0 + i * b / 2, p.ch[i < 8 ? 0 : i < 16 ? 1 : 2][2] + 12, .3, p.pulse * (i % 2 ? .4 : .75)); if (p.drum) for (const i of [0, 4, 8, 10]) this.drum(l.g, t0 + i * b, p.drum * (i === 10 ? .5 : 1));
  }
  private env(o: AudioNode, t: number, a: number, peak: number, end: number) { const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0004, end); g.connect(o); return g; }
  private osc(g: AudioNode, t: number, f: number, end: number, type: OscillatorType | null, det = 0) { const o = this.c.createOscillator(); if (type) o.type = type; else o.setPeriodicWave(this.wave); o.frequency.value = f; o.detune.value = det; o.connect(g); o.start(t); o.stop(end); return o; }
  private play(k: Inst, out: AudioNode, t: number, n: number, len: number, v: number) {
    const c = this.c, f = hz(n);
    if (k === 'piano') { const e = t + Math.max(1.8, len + 1.2), q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(700 + f * 2.2 * v + 500, t); q.frequency.exponentialRampToValueAtTime(350 + f, t + 1.2); q.connect(out); const g = this.env(q, t, .008, .17 * v, e); this.osc(g, t, f, e, null, -2); this.osc(g, t, f, e, null, 2.5); const h = c.createBufferSource(), hg = this.env(q, t, .002, .035 * v, t + .06); h.buffer = this.hiss; h.connect(hg); h.start(t, .1, .08); }
    if (k === 'pluck') { const e = t + 1.1, q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(f * 5 + 600, t); q.frequency.exponentialRampToValueAtTime(f + 150, t + .35); q.connect(out); this.osc(this.env(q, t, .004, .16 * v, e), t, f, e, 'triangle'); this.osc(this.env(q, t, .003, .045 * v, t + .3), t, f * 3.01, t + .3, 'sine'); }
    if (k === 'bell') { const e = t + 3.8; [[1, .12, 3.8], [2.76, .035, 1.3], [5.4, .014, .5]].forEach(([r, a, d]) => { this.osc(this.env(out, t, .003, a * v, Math.min(e, t + d)), t, f * r, t + d, 'sine'); }); }
    if (k === 'glass') { const e = t + len + 2.4, a = Math.min(.35, len * .3), g = this.env(out, t, a, .13 * v, e); this.osc(g, t, f, e, 'sine', -4); this.osc(g, t, f, e, 'sine', 5); this.osc(this.env(out, t, a, .025 * v, e), t, f * 2, e, 'sine'); }
    if (k === 'bow') { const e = t + len + .5, a = Math.min(.22, len * .3), q = c.createBiquadFilter(), g = c.createGain(); q.type = 'lowpass'; q.frequency.value = Math.min(2600, 500 + f * 2.4); q.Q.value = .4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.075 * v, t + a); g.gain.setValueAtTime(.075 * v, t + Math.max(a, len - .1)); g.gain.linearRampToValueAtTime(0, e); q.connect(g).connect(out); const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.1; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + Math.min(1, len)); vib.connect(vg); vib.start(t); vib.stop(e); for (const d of [-6, 6]) vg.connect(this.osc(q, t, f, e, 'sawtooth', d).detune); }
  }
  private pad(out: AudioNode, t: number, notes: number[], len: number, v: number, bright: number) { const c = this.c, a = Math.min(1.3, len * .4), e = t + len + 1.4, q = c.createBiquadFilter(), g = c.createGain(); q.type = 'lowpass'; q.frequency.setValueAtTime(bright * .6, t); q.frequency.linearRampToValueAtTime(bright, t + len * .6); q.frequency.linearRampToValueAtTime(bright * .6, e); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05 * v, t + a); g.gain.setValueAtTime(.05 * v, t + len); g.gain.linearRampToValueAtTime(0, e); q.connect(g).connect(out); notes.forEach((n, i) => { this.osc(q, t, hz(n), e, 'sawtooth', -7 + i); this.osc(q, t, hz(n), e, 'triangle', 6 - i); }); }
  private bass(out: AudioNode, t: number, n: number, len: number, v: number) { const c = this.c, e = t + len + .5, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.15 * v, t + .25); g.gain.setValueAtTime(.15 * v, t + len - .1); g.gain.linearRampToValueAtTime(0, e); g.connect(out); this.osc(g, t, hz(n), e, 'sine'); const h = c.createGain(); h.gain.value = .22; h.connect(g); this.osc(h, t, hz(n + 12), e, 'triangle'); }
  private drum(out: AudioNode, t: number, v: number) { const e = t + .9, o = this.osc(this.env(out, t, .006, .4 * v, e), t, 78, e, 'sine'); o.frequency.exponentialRampToValueAtTime(42, t + .25); const s = this.c.createBufferSource(), q = this.c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = 260; s.buffer = this.hiss; s.connect(q).connect(this.env(out, t, .004, .22 * v, t + .25)); s.start(t, 0, .3); }
}
/** 不即時播放，直接算出一段聲音，用來檢查音量 */
export async function render(m: Mood, sec: number) { const o = new OfflineAudioContext(2, sec * 24000, 24000), u = new Music(o, o.destination); u.level(1); u.cue(m); u.pump(sec); return o.startRendering(); }
