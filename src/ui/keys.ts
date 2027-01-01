/** 按鍵名稱：原文照 Windows 鍵盤寫，在 Mac 上顯示時換成 Mac 鍵盤上印的字 */
const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
export const MAC = /mac/i.test(nav.userAgentData?.platform || nav.platform || '');
export const macText = (t: string) => t.replace(/Ctrl\s?\+\s?([A-Z])\b/g, '⌘$1').replace(/Shift\s?\+\s?/g, 'shift+').replace(/\bShift\b/g, 'shift').replace(/\bCtrl\b/g, 'control').replace(/\bBackspace\b/g, 'delete').replace(/\bEnter\b/g, 'return').replace(/\bCapsLock\b/g, 'caps lock').replace(/\bEsc\b/g, 'esc').replace(/(?<!fn\+)\b(F(?:[1-9]|1[0-2]))\b/g, 'fn+$1');
/** 只能用在要顯示的文字，不要用在鍵碼上 */
export const key: (t: string) => string = MAC ? macText : t => t;
/** 右鍵：Mac 可以按住 control 點一下 */
export const btn = (e: MouseEvent) => MAC && e.button === 0 && e.ctrlKey ? 2 : e.button;
/** 網頁裡寫死的文字（操作說明、按鈕提示）一次換好 */
export function dress(root: HTMLElement) {
  if (!MAC) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) if (!/^(SCRIPT|STYLE)$/.test(n.parentElement?.tagName ?? '')) { const v = key(n.data); if (v !== n.data) n.data = v; }
  for (const e of root.querySelectorAll('[title],[aria-label]')) for (const a of ['title', 'aria-label']) { const v = e.getAttribute(a); if (v) e.setAttribute(a, key(v)); }
  root.querySelector('#keys tbody')?.insertAdjacentHTML('beforeend', '<tr><td>Mac</td><td>收油門也可以按 <kbd>-</kbd>；觸控板兩指滑動可縮放，<kbd>control</kbd>＋點一下等於滑鼠右鍵</td></tr>');
}
