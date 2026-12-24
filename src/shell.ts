// Small bridge to the native Android and Mac shells. On the web and iOS
// SatzTatzeShell is undefined and these functions do nothing.
declare global {
  interface Window {
    // The shells also take theme(), which public/theme-init.js calls.
    SatzTatzeShell?: { insets(): string; sync(modal: boolean): void; reading?(active: boolean): void }
    shellInsets?: (json: string) => void; shellBack?: (progress: number) => void
  }
}

let modals = 0

// Tell Android whether the app wants the back gesture (an open sheet or dialog,
// or history to go back through). Otherwise the system handles it.
export function syncBack() {
  try { window.SatzTatzeShell?.sync(modals > 0) } catch {}
}

export function trackModal(open: boolean) {
  modals = Math.max(0, modals + (open ? 1 : -1))
  syncBack()
}

// System bar, cutout and keyboard insets in CSS pixels. Android WebView does not
// report system bars through env(safe-area-inset-*), so the shell passes them in.
function applyInsets(json: string) {
  try {
    const {top = 0, right = 0, bottom = 0, left = 0, ime = false} = JSON.parse(json)
    const root = document.documentElement
    for (const [name, value] of [['sat', top], ['sar', right], ['sab', bottom], ['sal', left]] as const)
      root.style.setProperty('--' + name, Math.max(0, Number(value) || 0) + 'px')
    root.classList.toggle('keyboard', !!ime)
  } catch {}
}

window.shellInsets = applyInsets
// The Mac title bar disappears in full screen.
window.addEventListener('titleBar', event => applyInsets((event as CustomEvent<string>).detail))

// Android predictive back: while the back gesture is held, the open sheet or dialog
// shrinks toward its anchor. Releasing closes it; cancelling springs it back.
window.shellBack = (progress:number) => {
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]:not(.closing)')
  if (!dialog) return
  dialog.classList.toggle('dragging', progress>=0)
  dialog.style.transform = progress>=0 ? `scale(${1-progress*.08})` : ''
}
try { if (window.SatzTatzeShell) applyInsets(window.SatzTatzeShell.insets()) } catch {}
