import { TILE_SIZE } from '../config/platform';
import { WARDEN_PILLARS } from '../content/earthTemple';
import type { StoneWardenState, TempleLayout } from '../content/temples';

export const WARDEN = {
  radiusPx:19, idleTicks:75, windupTicks:108, lockTicks:48,
  chargePxPerTick:4, maxChargeTicks:240, stunTicks:330, recoverTicks:70,
  chargeDamage:26, plates:2, rockWarning:120, rockRadius:2.25*TILE_SIZE, rockDamage:16,
} as const;

export function createStoneWarden(layout: TempleLayout): StoneWardenState {
  const boss = layout.boss;
  const start = boss && 'start' in boss ? boss.start : layout.spawn;
  return {
    x: (start.x + .5) * TILE_SIZE, y: (start.y + .5) * TILE_SIZE, phase: 'idle', phaseUntilTick: 0,
    dirX: 0, dirY: 1000, seamsBroken: 0, seamHitThisStun: false,
    nextSlamTick: 0, slamAtTick: null, fogUntilTick: null, awake: false, fallen:0, kindled:0,
  };
}

export function pillarState(w: StoneWardenState, index: number) {
  if (w.seamsBroken >= WARDEN.plates || w.phase === 'defeated') return 'ruin';
  const bit=1<<index;
  if ((w.kindled??0)&bit) return 'spent';
  return (w.fallen??0)&bit ? 'vein' : 'standing';
}

export function igniteVein(w: StoneWardenState, index: number, tick: number) {
  if (!w.awake || pillarState(w,index)!=='vein') return false;
  w.kindled=(w.kindled??0)|(1<<index);
  w.seamsBroken++;
  // A plate tearing away interrupts the charge. Even the last plate
  // requires a fresh wall impact before the core can be struck.
  w.phase='recover';
  w.phaseUntilTick=tick+WARDEN.recoverTicks;
  return true;
}

interface WardenTickInput {
  tick:number;
  playerX:number;
  playerY:number;
  playerInArena:boolean;
  solidAt:(x:number,y:number)=>boolean;
}

function aim(w:StoneWardenState, x:number, y:number) {
  const dx=x-w.x, dy=y-w.y;
  const length=Math.hypot(dx,dy);
  if (length<1) return;
  w.dirX=Math.round(dx/length*1000);
  w.dirY=Math.round(dy/length*1000);
}

// Quantize once for both the predicted path and actual motion.
export function chargeStep(w:StoneWardenState) {
  const speed=WARDEN.chargePxPerTick+(w.seamsBroken>=WARDEN.plates?1:0);
  return {x:Math.round(w.dirX*speed/1000),y:Math.round(w.dirY*speed/1000)};
}

export function advanceStoneWarden(w:StoneWardenState,input:WardenTickInput) {
  const result={changed:false,playerDamage:0,shattered:false,impact:false};
  const {tick,playerX,playerY}=input;
  if (w.phase==='defeated') return result;
  if (!input.playerInArena) {
    if (w.awake) {
      w.awake=false;
      w.phase='idle';
      delete w.rockfall;
      result.changed=true;
    }
    return result;
  }
  if (!w.awake) {
    w.awake=true;
    w.phase='idle';
    w.phaseUntilTick=tick+WARDEN.idleTicks;
    result.changed=true;
  }
  // A saved fight can predate the pillars. Don't build one on an occupant.
  if (w.fallen===undefined) {
    w.fallen=0;
    WARDEN_PILLARS.forEach(({x,y},i)=>{
      const px=(x+.5)*TILE_SIZE,py=(y+.5)*TILE_SIZE;
      if (Math.hypot(px-playerX,py-playerY)<TILE_SIZE || Math.hypot(px-w.x,py-w.y)<WARDEN.radiusPx+9)
        w.fallen! |= 1<<i;
    });
    result.changed=true;
  }
  if (w.rockfall && tick>=w.rockfall.at) {
    if (Math.hypot(playerX-w.rockfall.x,playerY-w.rockfall.y)<=WARDEN.rockRadius)
      result.playerDamage=WARDEN.rockDamage;
    delete w.rockfall;
    result.impact=result.changed=true;
  }
  if (w.phase==='windup' && tick<w.phaseUntilTick-WARDEN.lockTicks) aim(w,playerX,playerY);
  if (w.phase!=='charge' && tick<w.phaseUntilTick) return result;
  result.changed=true;
  switch(w.phase) {
    case 'idle':
      w.phase='windup';
      w.phaseUntilTick=tick+WARDEN.windupTicks;
      aim(w,playerX,playerY);
      break;
    case 'windup':
      w.phase='charge';
      w.phaseUntilTick=tick+WARDEN.maxChargeTicks;
      break;
    case 'charge': {
      const delta=chargeStep(w);
      const x=w.x+delta.x, y=w.y+delta.y;
      for(const [i,p] of WARDEN_PILLARS.entries()) {
        if (pillarState(w,i)==='standing' && Math.hypot(x-(p.x+.5)*TILE_SIZE,y-(p.y+.5)*TILE_SIZE)<=WARDEN.radiusPx+8) {
          w.fallen=(w.fallen??0)|(1<<i);
          result.shattered=true;
        }
      }
      if (input.solidAt(x+Math.round(w.dirX*WARDEN.radiusPx/1000),y+Math.round(w.dirY*WARDEN.radiusPx/1000)) || tick>=w.phaseUntilTick) {
        w.phase='stunned';
        w.phaseUntilTick=tick+WARDEN.stunTicks;
        result.impact=true;
        break;
      }
      w.x=x; w.y=y;
      if (Math.hypot(playerX-x,playerY-y)<=WARDEN.radiusPx+5) {
        result.playerDamage=WARDEN.chargeDamage;
        w.phase='recover';
        w.phaseUntilTick=tick+WARDEN.recoverTicks;
      }
      break;
    }
    case 'stunned':
      w.phase='recover';
      w.phaseUntilTick=tick+WARDEN.recoverTicks;
      break;
    case 'recover':
      w.phase='idle';
      if (w.seamsBroken>=WARDEN.plates) {
        w.rockfall={x:Math.round(playerX),y:Math.round(playerY),at:tick+WARDEN.rockWarning};
        w.phaseUntilTick=w.rockfall.at+30;
      } else w.phaseUntilTick=tick+WARDEN.idleTicks;
      break;
  }
  return result;
}

export function hitStoneWarden(w:StoneWardenState, projectile:'arrow'|'lightning'|'fireball', tick:number) {
  if (w.seamsBroken<WARDEN.plates) return 'armoured';
  if (w.phase!=='stunned') return 'closed';
  if (projectile==='lightning') return 'wrong-spell';
  w.seamsBroken=3;
  w.phase='defeated';
  w.phaseUntilTick=tick;
  delete w.rockfall;
  return 'defeated';
}
