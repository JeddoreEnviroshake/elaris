import { expect, it } from 'vitest';
import { SurfaceMotion } from '../../src/three/surfaceMotion';

const bobber = { x: 7, z: 9 };

it('leaves a bounded trail, relaxes at rest and presses the grass on landing', () => {
  const motion = new SurfaceMotion();
  const step = (t:number,x:number,grounded=true,falling=false) =>
    motion.update(t,false,x,1,grounded,falling,false,bobber);
  step(0,0);
  for(let i=1;i<=10;i++) step(i*50,i);
  expect(motion.trail.value.x).toBeCloseTo(-1.8);
  for(let i=1;i<=5;i++) step(500+i*200,10);
  expect(Math.abs(motion.trail.value.x)).toBeLessThan(.02);
  step(1600,11,false,true);
  expect(motion.grass.value.x).toBe(10);
  expect(motion.grass.value.z).toBeLessThan(1);
  step(1700,12);
  expect(motion.grass.value.w).toBe(1);
  step(1900,12);
  expect(motion.grass.value.w).toBeLessThan(.25);
});

it('preserves velocity across borders and clears it on teleport, pause and disembark', () => {
  const motion = new SurfaceMotion();
  const step = (t:number,x:number,boat=true) => motion.update(t,false,x,0,!boat,false,boat,bobber);
  step(0,159);
  step(100,159.5);
  motion.shiftOrigin(-160,0);
  step(200,0);
  expect(motion.wake.value.z).toBeCloseTo(5*(1-Math.exp(-1.4)));
  step(300,20);
  expect(motion.wake.value.z).toBe(0);
  step(400,21);
  step(2000,22);
  expect(motion.wake.value.z).toBe(0);
  step(2100,23);
  step(2200,23,false);
  expect(motion.wake.value.z).toBe(0);
});

it('tracks the rendered bobber and restarts ripples at a bite and during the fight', () => {
  const motion = new SurfaceMotion();
  const ring = motion.rings.value;
  motion.update(0,false,1,1,true,false,false,bobber,'waiting');
  motion.update(250,false,1,1,true,false,false,bobber,'waiting');
  expect(ring.toArray()).toEqual([7,9,.32,.25]);
  motion.update(300,false,1,1,true,false,false,bobber,'bite');
  expect(ring.toArray()).toEqual([7,9,1,0]);
  motion.update(350,false,1,1,true,false,false,{x:4,z:5},'fight');
  expect(ring.toArray()).toEqual([4,5,.72,0]);
  motion.update(400,true,1,1,true,false,false,bobber,'fight');
  for(const uniform of [motion.rings,motion.grass,motion.wake,motion.trail]) expect(uniform.value.length()).toBe(0);
  motion.update(450,false,1,1,true,false,false,bobber);
  expect(ring.length()).toBe(0);
});
