import type { AreaThemeId } from '../simulation/state';
import { smoothGeography } from '../content/worldGeography';
import { WORLD_TILES } from '../config/platform';

/** Shape the existing relief, never the collision map. The outside band
 * returns to the shared world height before a neighbouring theme begins. */
export function biomeHeight(theme:AreaThemeId, base:number, x:number, z:number, phase:number):number {
  const edge = Math.min(x,z,WORLD_TILES-x,WORLD_TILES-z);
  if (edge<=4 || theme==='mountain' || theme==='elaris') return base;
  const t = phase*Math.PI*2;
  let height:number;
  switch(theme) {
    case 'meadow': {
      const roll = .5+.5*Math.sin(x/13+z/24+t+.65*Math.sin(z/16));
      height = .64*base + 1.05*roll*roll;
      break;
    }
    case 'forest': {
      const spine = .5+.5*Math.cos(x/7.8-z/28+t+Math.sin(z/15));
      height = .77*base + 1.32*spine*spine*(.72+.28*Math.sin(z/12+t));
      break;
    }
    case 'thicket': {
      const clump = .5+.25*Math.sin(x/4.8+z/8+t)+.25*Math.cos(z/4.6-x/7.4-t);
      height = .58*base + 1.18*clump*clump;
      break;
    }
    case 'marsh': {
      const mound = Math.max(0,Math.sin(x/3.8+t)*Math.cos(z/5.3+x/11));
      height = .16*base + .33*mound*mound;
      break;
    }
  }
  return base+(Math.min(3.95,height)-base)*smoothGeography((edge-4)/26);
}

/** Wet edge, dry bank, reed tips and mature blade height in tiles. */
export const SHORE = {
  meadow: {wet:0x877553,dry:0xd6bc85,tip:0xe4cb78,height:.49},
  forest: {wet:0x3e5043,dry:0x889059,tip:0x96be71,height:.68},
  thicket:{wet:0x6d493a,dry:0xbd8658,tip:0xd99a62,height:.56},
  marsh:  {wet:0x344439,dry:0x798260,tip:0xc0b975,height:1.05},
  mountain:{wet:0x827b69,dry:0xb4aa8c,tip:0x7e8c59,height:.4},
  elaris:{wet:0x827b69,dry:0xb4aa8c,tip:0x7e8c59,height:.4},
} satisfies Record<AreaThemeId,{wet:number;dry:number;tip:number;height:number}>;
