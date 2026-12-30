import { coordinateHash } from '../simulation/biomes';

/** Normalize the legacy signed hash locally; never alter world generation. */
export const artNoise=(seed:number,x:number,z:number):number=>{
  const value=coordinateHash(seed,x,z);return value<0?value+1:value;
};
