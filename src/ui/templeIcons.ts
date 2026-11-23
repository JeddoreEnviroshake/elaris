/** Original local silhouettes. Callers supply unlock/discovery state. */
export type TempleSigil = 'root' | 'ember' | 'tide' | 'crown';
export type TempleRune = 'lightning' | 'fireball' | 'levitation' | 'shield' | 'gale' | 'chain-lightning' | 'flame-nova' | 'meteor';
const SIGILS: Record<TempleSigil,string> = {
  root:'M12 3v12m0-6L7 5m5 6 5-5M12 14l-6 7m6-7 6 7m-6-7v8M6 21l1-5m11 5-1-5',
  ember:'M13 2c1 6-5 6-3 11 1-2 3-3 4-5 5 5 7 9 3 13-3 3-10 2-12-2C2 12 8 9 13 2Zm-1 12c-5 5-2 8 1 7 3-1 3-4-1-7Z',
  tide:'M3 15c4-1 3-6 8-8 4-2 8 1 8 4-5-3-8 0-7 3 1 3 5 3 9 1M3 19c3-2 5 2 9 0s5 2 9 0M7 4l2-2m9 3 2 1',
  crown:'M3 8 8 12l4-8 4 8 5-4-3 11H6L3 8Zm3 14h12M12 1v1M1 6l1 1m20-1-1 1',
};
const RUNES: Record<TempleRune,string> = {
  lightning:'M14 2 5 14h7l-2 8 9-13h-7l2-7Z',
  fireball:'M16 2c-1 5 5 6 4 12-1 8-13 9-16 2C1 10 8 7 9 3c0 5 2 7 3 8 4-2 3-6 4-9Z',
  levitation:'m5 12 7-8 7 8h-4v6H9v-6H5Zm-1 9h16M2 16h3m14 0h3',
  shield:'m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6l9-4Zm0 4v12m-5-8h10',
  gale:'M3 8h12c6 0 5-7 1-5M2 12h17c5 0 4 7 0 5M4 16h8c5 0 4 7 0 5',
  'chain-lightning':'M13 2 7 11h5l-3 6 6-8h-5l3-7ZM18 13l-2 4h3l-2 5M6 14l-2 3h3l-2 4',
  'flame-nova':'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2',
  meteor:'M15 9a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM2 2l9 9M7 2l6 6M2 7l6 6',
};
const COLORS: Record<TempleSigil,string> = {root:'#a4bd76',ember:'#e8a457',tide:'#79c6ca',crown:'#c1b4e6'};
const SVG_NS='http://www.w3.org/2000/svg';
const cache=new WeakMap<HTMLElement,string>();

/** Stable DOM until the displayed state changes. Accessible names belong to the button. */
export function setTempleRuneIcon(container:HTMLElement,rune:TempleRune,locked:boolean,size=24):void {
  const key=`${rune}:${locked}:${size}`;
  if(cache.get(container)===key&&container.firstElementChild?.getAttribute('data-temple-icon')===key)return;
  const svg=document.createElementNS(SVG_NS,'svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width',String(size));svg.setAttribute('height',String(size));
  svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.setAttribute('data-temple-icon',key);
  svg.setAttribute('fill',locked?'#777e72':'none');svg.setAttribute('stroke',locked?'#afb29f':'currentColor');
  svg.setAttribute('stroke-width','1.6');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
  svg.innerHTML=`<path d="${RUNES[rune]}"/>${locked?'<rect x="14" y="15" width="8" height="7" rx="1" fill="#24352d"/><path d="M16 15v-2a2 2 0 0 1 4 0v2" fill="none"/>':''}`;
  svg.style.display='block';container.replaceChildren(svg);cache.set(container,key);
}

export function templeSigilSvg(sigil:TempleSigil,lit=true):string {
  return `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24" fill="none" stroke="${lit?COLORS[sigil]:'#939780'}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${SIGILS[sigil]}"/></svg>`;
}

/** Canvas atlas marker, no image loading or per-frame allocation. */
export function drawTempleCornerIcon(ctx:CanvasRenderingContext2D,x:number,y:number,sigil:TempleSigil,completed:boolean,size=24):void {
  ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/24,size/24);
  ctx.fillStyle='#172b22';ctx.strokeStyle=completed?COLORS[sigil]:'#b7a375';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(24,12);ctx.lineTo(12,24);ctx.lineTo(0,12);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.translate(4,4);ctx.scale(2/3,2/3);ctx.lineWidth=2.1;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.stroke(new Path2D(SIGILS[sigil]));ctx.restore();
}
