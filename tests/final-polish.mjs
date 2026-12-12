import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
function extract(start,end){const i=source.indexOf(start),j=source.indexOf(end,i+start.length);assert.ok(i>=0&&j>i);return source.slice(i,j)}
const daysSource=extract('function days(){','function date(d)');
const days=new Function('$',daysSource+';return days;')(()=>field);
const field={value:'2026-12'};
assert.equal(days(),31);field.value='2028-02';assert.equal(days(),29);field.value='';assert.equal(days(),0);field.value='2026-13';assert.equal(days(),0);
const listener=extract("$('multi').addEventListener('change',","\n\n$('lockMonth')");
let handler,selected={id:'old'},mode=true,rendered=0;const picks=new Map([['old',{}]]),detail={textContent:''};
new Function('$','bulkPicking','picks','render','selected',listener)(id=>id==='multi'?{addEventListener:(_,fn)=>handler=fn}:detail,()=>mode,picks,()=>rendered++,selected);
handler();assert.equal(picks.size,1);mode=false;handler();assert.equal(picks.size,0);assert.equal(rendered,2);
assert.ok(source.includes("if(unchanged){busy=false;"));
assert.ok(source.indexOf('if(unchanged){busy=false;')<source.indexOf('guards=g.filter'));
assert.ok(source.includes('if(box.dataset.summaryKey!==key)'));
assert.ok(source.includes('if(panel.dataset.summaryKey===key)return'));
assert.ok(source.includes("typeof number.animate==='function'"));
console.log('Final polish regression checks passed');
