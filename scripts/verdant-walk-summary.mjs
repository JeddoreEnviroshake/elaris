// Usage: node scripts/verdant-walk-summary.mjs tmp/verdant-route/<pass>/<profile>/rows.json ...
// Compare actual scene draws separately from animation callbacks. A 30 Hz cap
// skips callbacks, and a covered crossing may suspend rendering altogether.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
assert(files.length, 'Specify at least one verdant-walk rows.json');
for (const file of files) {
  const rows = JSON.parse(readFileSync(file,'utf8'));
  const groups = new Map();
  const laps = rows.filter(row=>row.leg.startsWith('lap '));
  function collect(key, row) {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  for (const row of rows) {
    if (laps.length) collect(row.leg.startsWith('lap ') ? row.leg : 'walk',row);
    collect('all',row);
  }
  if (laps.length) {
    const names = [...new Set(laps.map(r=>r.leg))];
    if (names.length>=6) {
      groups.set('first 3',laps.filter(r=>names.slice(0,3).includes(r.leg)));
      groups.set('last 3',laps.filter(r=>names.slice(-3).includes(r.leg)));
    }
    groups.set('sustained',laps);
  }
  console.log(file);
  console.log('segment    sec   draws  median    p95    p99    max    >50   >100   cover   rAF>25   roomMax');
  for(const [label, segment] of groups) {
    const intervals=[];
    let time=0, previous=null, room=0;
    for(const row of segment) {
      time+=row.ms;
      room=Math.max(room,row.parts.streamTownRooms ?? 0);
      if (row.parts.render===undefined) continue;
      if (previous!==null) intervals.push(time-previous);
      previous=time;
    }
    assert(intervals.length>0,'No draws in '+label);
    intervals.sort((a,b)=>a-b);
    const q=p=>intervals[Math.floor(intervals.length*p)].toFixed(1);
    // Allow for 0.1 ms timestamp rounding at exact refresh multiples.
    const values=[Math.round(time/1000),intervals.length+1,q(.5),q(.95),q(.99),intervals.at(-1).toFixed(1),
      intervals.filter(t=>t>50.11).length,intervals.filter(t=>t>100.11).length,
      segment.filter(r=>r.cover).length,segment.filter(r=>r.ms>25).length,room.toFixed(1)];
    console.log(label.padEnd(9)+values.map((v,i)=>String(v).padStart([5,8,8,7,7,7,7,7,8,9,10][i])).join(''));
  }
}
