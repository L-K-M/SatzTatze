// Copy text for the reader. The clipboard API needs a secure page and a tap;
// in some embedded browsers it is missing or refused, so the older method
// answers when it is. Both are called straight from the click.
export async function copyText(text:string) {
  try {
    if(window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* The way below still works in most embedded browsers. */ }
  const focused=document.activeElement as HTMLElement|null
  const area=document.createElement('textarea')
  area.value=text
  area.readOnly=true
  area.style.cssText='position:fixed;top:0;opacity:0'
  document.body.append(area)
  area.select()
  let copied=false
  try {copied=document.execCommand('copy')} catch { /* Nothing to copy with. */ }
  area.remove()
  focused?.focus({preventScroll:true})
  return copied
}
