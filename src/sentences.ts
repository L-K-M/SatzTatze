const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('de',{granularity:'sentence'}) : null

export function splitSentences(paragraph:string) {
  const parts = segmenter ? Array.from(segmenter.segment(paragraph), p=>p.segment.trim())
    : paragraph.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„])/u)
  const lines:string[] = []
  for (let part of parts) {
    if (/\b(?:Dr|Prof|Fr|Hr|Nr|bzw|z\.\s?B|usw)\.$/u.test(lines.at(-1) ?? '')) {
      part = lines.pop() + ' ' + part
    }
    // Put an upper bound on a tap even for books with missing punctuation.
    while(part.length > 500) {
      const end = Math.max(part.lastIndexOf(' ',500),250)
      lines.push(part.slice(0,end))
      part = part.slice(end).trimStart()
    }
    if(part) lines.push(part)
  }
  return lines
}
