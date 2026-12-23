import {PawPrint,Star} from 'lucide-preact'
import {roundSize} from './cards'
import {cardText} from './cardText'

function Pine({x,y,h}:{x:number;y:number;h:number}){
  return <path transform={`translate(${x} ${y}) scale(${h/80})`} fill="currentColor"
    d="M-3 0v-12h-23l14-21h-9l14-20h-8L0-80l15 27H7l14 20h-9l14 21H3V0Z"/>
}

// Each pair has its own route. At the fifth stamp the fox reaches the star.
export function Trail({paws,celebrate=false}:{paws:number;celebrate?:boolean}){
  const t=cardText()
  const step=paws%roundSize
  const position=celebrate&&paws>0&&!step?roundSize:step
  const level=Math.floor(paws/roundSize)+1
  const y=[127,113,125,111,123,108]
  return <div data-season={(level-1)%4} class={'trail'+(celebrate?' celebrate':'')}>
    <div class="trail-stats"><b>{t.level(level)}</b><span><PawPrint size={18}/>{t.paws(paws)}</span></div>
    <svg viewBox="0 0 600 164" aria-hidden="true" class="meadow">
      <path fill="var(--sky)" d="M0 0h600v164H0z"/>
      <circle cx="385" cy="52" r="28" fill="var(--sun)"/>
      <path fill="var(--cloud)" d="M132 43q5-10 16-9a15 15 0 0 1 29-1q16-3 20 10Zm140 11q4-9 14-7a12 12 0 0 1 22-2q11-1 15 9Zm171 17q7-12 20-10a20 20 0 0 1 39-3q16-3 23 13Z"/>
      <path fill="var(--peak)" d="M30 105 112 63l27 13 82-49 56 42 28-9 42 21 70-40 52 39 50-17 81 46v55H0Z"/>
      <path fill="var(--cloud)" d="m179 52 42-25 37 28-24-9-6 7-14-12-9 10-5-4Zm208 6 30-17 23 17-18-6-5 5-6-6Z"/>
      <path fill="var(--hill)" d="M0 80Q99 56 198 88T381 83Q491 45 600 87v77H0Z"/>
      <g style={{color:"var(--hill)"}}>
        {[0,26,63,83,111,146,304,325,347,475,493,523,566].map((x,i)=><Pine key={x} x={x} y={88+(i%3)*5} h={32+(i%4)*6}/>)}
      </g>
      <path fill="var(--field)" d="M0 94q36-6 111 0t165 0t138-2T600 82v82H0Z"/>
      <g style={{color:"var(--trees)"}}>
        <Pine x={4} y={130} h={94}/><Pine x={34} y={106} h={60}/>
        <Pine x={569} y={108} h={70}/><Pine x={599} y={134} h={104}/>
      </g>
      <path d="M-10 151C70 119 126 100 199 118S274 121 344 111 435 146 610 91" fill="none" stroke="var(--path)" stroke-width="23"/>
      <path fill="var(--trees)" d="M0 136q49-6 110 28H0Zm600-18q-47 2-126 46h126Z"/>
      <path fill="none" stroke="var(--sun)" stroke-linecap="round" stroke-width="4" d="M87 97l1 2m7-5 1 2m81 49 1 2m11-5 1 2m113-51 1 2m7-7 1 2m164 58 1 2m7-7 1 2m67-4 1 2"/>
      {y.map((height,i)=>i>0&&<g key={i} transform={`translate(${55+i*97},${height})`}>
        <circle r={16} fill={i<=position?'#0b6655':'#fff1cd'} stroke="#8a622f" stroke-width="1.5"/>
        {i===roundSize?<Star x={-11} y={-11} size={22} color="#96440c" fill="#ffb72e"/>:
          <PawPrint x={-11} y={-11} size={22} color={i<=position?'white':'#8a622f'} fill="currentColor"/>}
      </g>)}
      <g class="traveller" style={{transitionDuration:position?undefined:'0s',transform:`translate(${55+position*97}px,${y[position]}px)`}}>
        <ellipse rx="28" ry="6" fill="#153a36" opacity=".22"/>
        <g key={paws} class="fox-hop">
          <path fill="#e85b20" d="M-5-2Q-43 4-40-30Q-21-28-5-2"/>
          <path fill="#fff1d5" d="M-40-30q11 1 17 9l-6 3 1 6-9-3q-4-8-3-15"/>
          <ellipse cy="-14" rx="16" ry="17" fill="#ee6826"/>
          <ellipse cy="-12" rx="10" ry="12" fill="#ffefd2"/>
          <path stroke="#63312a" stroke-linecap="round" stroke-width="7" d="M-9-4v3m18-3v3"/>
          <image href="./fox.svg" x={-29} y={-70} width={58} height={55}/>
        </g>
      </g>
    </svg>
    {celebrate && <div class="star-burst" aria-hidden="true">
      {Array.from({length:5},(_,i)=><Star key={i} size={i%2?16:23} fill="currentColor" style={{left:(position>=3?5:56)+i*8+'%',animationDelay:(i*71%260)+'ms'}}/>)}
    </div>}
  </div>
}
