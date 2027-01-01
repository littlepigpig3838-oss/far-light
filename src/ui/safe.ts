/** 有些瀏覽器設定不准網頁存任何東西，連讀都會出錯。先換成暫時的記憶體，遊戲才開得起來；要最早載入 */
class Mem { private m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, String(v)); } removeItem(k: string) { this.m.delete(k); } }
const usable = (n: 'localStorage' | 'sessionStorage') => { try { const s = window[n]; s.getItem('far-light-1'); return true; } catch { try { Object.defineProperty(window, n, { value: new Mem(), configurable: true }); } catch { /* */ } return false; } };
/** 瀏覽器能不能留住進度 */ export const canKeep = usable('localStorage'); usable('sessionStorage');
/** 這台電腦能不能畫 3D */
export function canDraw() { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } }
