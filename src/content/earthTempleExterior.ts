/** Shared Earth exterior frame. The interior instance has its own unchanged layout. */
export const EARTH_EXTERIOR = {
  centerX:80, centerY:80, rotation:Math.PI,
  door:{tileX:80,tileY:28,outsideDy:-1 as const},
  approach:{x:64,y:14,w:33,h:30},
} as const;

/** Ground-level structural masses in the sculpt's original local coordinates. */
const SOLID_RECTS = [
  {x:-65,y:-64,w:130,h:104}, // the ziggurat base; higher terraces sit inside it
  {x:-17,y:35.5,w:12,h:17}, {x:5,y:35.5,w:12,h:17}, // vestibule wings
  {x:-6,y:50.25,w:2.8,h:3.5}, {x:3.2,y:50.25,w:2.8,h:3.5}, // door jambs
  {x:-7.5,y:47.5,w:1.4,h:5}, {x:6.1,y:47.5,w:1.4,h:5}, // buttresses
] as const;

/** The same cliff placements are used by the renderer and ground collision. */
export const EARTH_EXTERIOR_CLIFFS = [-1,1].flatMap(side=>Array.from({length:6},(_,index)=>({
  x:side*(16+index*8), y:3+index%3, z:35-Math.sin(index)*7,
  scaleX:5, scaleY:7+index%4, scaleZ:6,
})));

/** A solid terrain tile, including the building's back; the door corridor stays open. */
export function earthExteriorSolidTile(tileX:number,tileY:number):boolean {
  // Invert the 180-degree art transform to sample its local structural footprint.
  const x=EARTH_EXTERIOR.centerX-(tileX+.5),y=EARTH_EXTERIOR.centerY-(tileY+.5);
  if(SOLID_RECTS.some(rect=>x>=rect.x&&x<rect.x+rect.w&&y>=rect.y&&y<rect.y+rect.h))return true;
  return EARTH_EXTERIOR_CLIFFS.some(cliff=>{
    const dx=(x-cliff.x)/(cliff.scaleX*.85),dy=(y-cliff.z)/(cliff.scaleZ*.85);
    return dx*dx+dy*dy<=1;
  });
}
