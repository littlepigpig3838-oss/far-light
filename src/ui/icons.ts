import type { Cat, PartDef } from '../sim/parts.ts';
const S = (b: string) => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${b}</svg>`;
export const ICON = {
  command: S('<path d="M12 6h8l5 17H7z"/><circle cx="16" cy="15" r="2.6"/><path d="M7 26h18"/>'), tank: S('<rect x="9" y="4" width="14" height="24" rx="3"/><path d="M9 11h14M9 21h14"/>'),
  engine: S('<path d="M11 5h10v6H11zM13 11c0 6-4 8-5 14h16c-1-6-5-8-5-14"/><path d="M12 28v2M16 28v2M20 28v2"/>'), solid: S('<path d="M11 10l5-7 5 7v14H11zM12 24l-2 5h12l-2-5M11 16h10"/>'),
  dec: S('<path d="M8 5h16v7H8zM8 20h16v7H8z"/><path d="M4 16h24" stroke-dasharray="3 3"/>'), rdec: S('<path d="M5 4h8v24H5zM21 8h7v16h-7z"/><path d="M17 5v22" stroke-dasharray="3 3"/>'),
  link: S('<path d="M8 5h16v6H8zM8 21h16v6H8zM12 11v10M20 11v10"/>'), aero: S('<path d="M8 27V14L22 5v22zM8 20h14"/>'), land: S('<path d="M4 14a12 9 0 0 1 24 0zM4 14l12 14 12-14M12 14l4 14 4-14"/>'),
  util: S('<path d="M17 3L7 18h8l-2 11 12-16h-9z"/>'), roll: S('<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="4"/><path d="M16 5v7M16 20v7M5 16h7M20 16h7"/>'), fair: S('<path d="M14 28V6C9 10 8 16 8 28zM18 28V6c5 4 6 10 6 22z"/>'), lamp: S('<path d="M10 12a6 6 0 1 1 12 0c0 4-3 5-3 9h-6c0-4-3-5-3-9zM13 25h6"/>'), panel: S('<path d="M3 9h26v14H3zM11.7 9v14M20.300 9v14M3 16h26"/>'),
  legs: S('<path d="M11 4h10v9H11zM12 13L5 27M20 13l7 14M2 28h7M23 28h7"/>'), rcs: S('<circle cx="16" cy="16" r="4"/><path d="M16 9V3M16 23v6M9 16H3M23 16h6M13 5l3-3 3 3M13 27l3 3 3-3"/>'), brake: S('<path d="M12 4v24M12 7l12 6M12 17l12 6"/>'), arm: S('<path d="M5 27h8M9 27V15l9-8 6 8v5M20 20h8M21 20v4M27 20v4"/>'), sci: S('<path d="M12 4h8M13.500 4v9L6 26c-.6 1.200.2 2 1.300 2h17.400c1.100 0 1.900-.8 1.300-2l-7.500-13V4M10 20h12"/>'),
  sym: S('<circle cx="16" cy="16" r="4"/><circle cx="16" cy="5" r="2.6"/><circle cx="16" cy="27" r="2.6"/><circle cx="5" cy="16" r="2.6"/><circle cx="27" cy="16" r="2.6"/>'), snap: S('<path d="M5 26h22M5 26L23 7"/><path d="M16 26a12 12 0 0 0-3-8.500"/>'), place: S('<path d="M7 4l17 11-8 2-3 8z"/>'), offset: S('<path d="M16 3v26M3 16h26M12 7l4-4 4 4M12 25l4 4 4-4M7 12l-4 4 4 4M25 12l4 4-4 4"/>'),
  mirror: S('<path d="M16 3v5M16 11v4M16 18v4M16 25v4"/><path d="M12 8v16H3z"/><path d="M20 8v16h9z" fill="currentColor"/>'), root: S('<circle cx="16" cy="7" r="4" fill="currentColor"/><path d="M16 11v7M16 18l-8 4M16 18l8 4"/><circle cx="7" cy="25" r="3"/><circle cx="25" cy="25" r="3"/>'),
  rotate: S('<path d="M26 16a10 10 0 1 1-3-7"/><path d="M24 3v7h-7"/>'),
  com: S('<circle cx="16" cy="16" r="11"/><path d="M16 5a11 11 0 0 1 11 11H16zM16 27A11 11 0 0 1 5 16h11z" fill="currentColor"/>'), cot: S('<circle cx="16" cy="10" r="6"/><path d="M16 16v12M11 23l5 5 5-5"/>'), col: S('<circle cx="16" cy="22" r="6"/><path d="M16 16V4M11 9l5-5 5 5"/>'), report: S('<path d="M7 4h14l5 5v19H7zM12 14h9M12 19h9M12 24h5"/>'), map: S('<circle cx="16" cy="16" r="6"/><ellipse cx="16" cy="16" rx="14" ry="6" transform="rotate(-25 16 16)"/>'), help: S('<circle cx="16" cy="16" r="12"/><path d="M12 13a4 4 0 1 1 5.500 3.600c-1 .5-1.500 1-1.500 2.400M16 23v.5"/>'), menu: S('<path d="M6 9h20M6 16h20M6 23h20"/>'),
};
export const EXTRA = { bay: S('<path d="M10 28V6c-4 3-6 9-6 22zM22 28V6c4 3 6 9 6 22zM14 12h4v10h-4z"/>'), mine: S('<path d="M11 4h10v7H11zM13 11v7l3 10 3-10v-7M12 15h8M13 20h6"/>') };
export const catIcon = (c: Cat) => ICON[c];
/** 分節清單用的零件圖示 */
export const partIcon = (p: PartDef) => p.solid ? ICON.solid : p.engine ? ICON.engine : p.dec === 'radial' ? ICON.rdec : p.dec ? ICON.dec : p.chute || p.drogue ? ICON.land : p.fair ? ICON.fair : ICON.tank;
const m = (c: string, b: string) => `<svg viewBox="0 0 32 32" fill="none" stroke="${c}" stroke-width="2.600" stroke-linecap="round" aria-hidden="true">${b}</svg>`;
export const MARK: Record<string, string> = {
  node: m("#a9c8ff", "<path d=\"M16 4v24M4 16h24M8 8l16 16M24 8L8 24\"/>"),
  hold: m('#e8edf0', '<path d="M4 16h7l5 5 5-5h7"/>'), guide: m('#55b4ff', '<path d="M16 4v8M16 20v8M4 16h8M20 16h8"/><circle cx="16" cy="16" r="2"/>'),
  prograde: m('#f2b65a', '<path d="M16 5l11 11-11 11L5 16z"/><circle cx="16" cy="16" r="1.4"/>'), retrograde: m('#f2b65a', '<path d="M20 7l9 9-9 9M12 7l-9 9 9 9M11 16h10"/>'),
  normal: m('#f08fa0', '<path d="M12 28V4l12 6-12 6"/>'), antinormal: m('#f08fa0', '<path d="M12 4v24l12-6-12-6"/>'),
  radial: m('#8fe0d4', '<path d="M5 19a11 11 0 0 0 22 0M11 19a5 5 0 0 0 10 0"/><circle cx="16" cy="10" r="1.6"/>'), antiradial: m('#8fe0d4', '<path d="M5 13a11 11 0 0 1 22 0M11 13a5 5 0 0 1 10 0"/><circle cx="16" cy="22" r="1.6"/>'),
};
