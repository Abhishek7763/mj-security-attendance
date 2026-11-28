import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const source=readFileSync('app.js','utf8');
for(const file of ['app.js','owner.js','guards.js','reports.js']) {
 const s=readFileSync(file,'utf8').replace(/^import .*$/gm,'').replace(/\bexport\s+(?=async function|function|const)/g,'');
 new vm.Script('(async function(){'+s+'})',{filename:file});
}
const counts=source.match(/function counts\(g\)\{[^\n]+/)[0];
const mark=source.match(/function shiftMark\(r,s\)\{[^}]+\}/)[0];
const ctx=vm.createContext({days:()=>1,rec:()=>ctx.row});
vm.runInContext(counts+'\n'+mark,ctx);
for(const [day,night,ot,expected,marks] of [['P',null,'night',[1,0,1],['P',null]],[null,'P','night',[1,0,1],[null,'P']],['P','P','day',[1,1,2],['O','P']],['P','P','night',[1,1,2],['P','O']],['A','A','night',[0,0,0],['A','A']],[null,null,'night',[0,0,0],[null,null]]]){
 ctx.row={day_status:day,night_status:night,ot_shift:ot};
 assert.deepEqual(Array.from(ctx.counts({})),expected);
 assert.deepEqual(['day','night'].map(s=>ctx.shiftMark(ctx.row,s)),marks);
}
console.log('Syntax and six attendance cases passed');

const {shiftCoverage} = await import('../manpower.mjs');
for (const [present,blank,target,short,pending] of [[0,6,null,null,0],[0,6,0,0,0],[1,4,3,0,2],[1,1,4,2,1],[2,0,3,1,0],[4,0,2,0,0]]) {
  assert.deepEqual(shiftCoverage(present,blank,target),{short,pending});
}
console.log('Six configured-target and pending-mark cases passed');
