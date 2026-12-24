// Apply the saved appearance before first paint. The app repeats this on
// load and on cross-tab changes; keep the resolution rules in sync with src/theme.ts.
(function() {
  var choice = 'auto'
  try { choice = localStorage.getItem('theme') || 'auto' } catch (e) {}
  var resolved = choice === 'light' || choice === 'sepia' || choice === 'dark'
    ? choice
    : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  document.documentElement.dataset.theme = resolved
  var colour = resolved === 'dark' ? '#0e1513' : resolved === 'sepia' ? '#f4ecdb' : '#f4f8f6'
  var meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = colour
})()
