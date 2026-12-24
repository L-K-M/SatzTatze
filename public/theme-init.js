// A plain script in the head runs before the first paint, so the page never
// shows the wrong colours first. src/theme.ts calls applyTheme() after a change.
{
  const system=matchMedia('(prefers-color-scheme: dark)')
  // The same as --bg in src/style.css, for the browser and the native windows.
  const paper={light:'#f4f8f6',sepia:'#f4ecdb',dark:'#0e1513'}
  self.applyTheme=()=>{
    let choice
    try{choice=localStorage.getItem('theme')}catch{}
    if(!Object.hasOwn(paper,choice))choice='auto'
    const theme=choice==='auto'?system.matches?'dark':'light':choice, dark=theme==='dark'
    const root=document.documentElement
    root.dataset.theme=theme
    root.style.colorScheme=dark?'dark':'light'
    document.querySelector('meta[name=theme-color]').content=paper[theme]
    // System bars and windows follow the reader in the native apps.
    try{self.SatzTatzeShell?.theme?.(choice,dark,paper[theme])}catch{}
    try{self.webkit?.messageHandlers?.appearance?.postMessage(choice)}catch{}
  }
  self.applyTheme()
  system.addEventListener('change',self.applyTheme)
  addEventListener('storage',e=>{if(!e.key||e.key==='theme')self.applyTheme()})
}
