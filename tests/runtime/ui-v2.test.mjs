import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSvg} from '../../runtime/model.mjs';
import {ImageBudget,startRenderLoop,FRAME_MS,TICK_MS,MAX_BUFFERED_BYTES,marqueeOffset} from '../../runtime/ui.mjs';
const candidates=(count,seen)=>Array.from({length:count},(_,index)=>({index,key:index,urgent:false,lastSent:seen.get(index)}));
function peakWithin(times,window){return Math.max(0,...times.map(time=>times.filter(value=>value>time-window&&value<=time).length));}
test('automatic EMPTY is one centered text node and no header, icon or footer',()=>{
  const svg=renderSvg('empty','Ignored full header',11,{labelArt:{png:'ignored'},offset:2});
  assert.equal((svg.match(/<text /g)||[]).length,1);assert.equal((svg.match(/EMPTY/g)||[]).length,1);
  assert.match(svg,/x="32" y="32"[^>]*text-anchor="middle"[^>]*dominant-baseline="central"/);
  assert.match(svg,/width="64" height="64"/);assert.doesNotMatch(svg,/image|clipPath|Ignored|path |circle|title/);
});
test('five animated keys reach10fps and15keys share75/s with strictrolling15/200 cap',()=>{
  for(const count of [5,15]){
    const budget=new ImageBudget(),seen=new Map(),times=[],perKey=Array.from({length:count},()=>[]);
    for(let now=100;now<=10000;now+=100)for(const item of budget.select(candidates(count,seen),now)){seen.set(item.key,now);times.push(now);perKey[item.key].push(now);}
    assert.equal(times.length,count===5?500:750);assert.ok(peakWithin(times,200)<=15);assert.ok(peakWithin(times,1000)<=75);
    assert.ok(perKey.every(values=>values.length===(count===5?100:50)));
  }
});
test('semantic updates win over animation and saturation coalesces without a framequeue',()=>{
  const budget=new ImageBudget(),seen=new Map();
  for(const item of budget.select(candidates(15,seen),100))seen.set(item.key,100);
  const pending=candidates(15,seen);pending[0].urgent=true;pending[0].latestState='error';
  const next=budget.select(pending,200);assert.equal(next[0].key,0);assert.equal(next[0].latestState,'error');
  assert.equal(budget.select(pending,201,MAX_BUFFERED_BYTES).length,0);assert.ok(budget.sent.length<=15);
  const prior=budget.sent.slice();assert.equal(budget.select(pending,NaN).length,0);assert.deepEqual(budget.sent,prior);
});
test('slightlyearlywakeups wait their monotonicdeadline and never cause299msbudgetgaps',()=>{
  let now=0,pending=null,stopped=0,callbacks=0;const budget=new ImageBudget(),seen=new Map(),perKey=Array.from({length:15},()=>[]);
  const stop=startRenderLoop(time=>{callbacks++;for(const item of budget.select(candidates(15,seen),time)){seen.set(item.key,time);perKey[item.key].push(time);}},{now:()=>now,setTimer:(fn,delay)=>{pending={fn,delay};return 1;},clearTimer:()=>{stopped++;pending=null;}});
  // Each ordinary100ms timeout wakes0.1ms early; the remainder wake follows its1ms delay.
  while(callbacks<100){const {fn,delay}=pending;pending=null;now+=delay===100?99.9:delay;fn();}
  stop();assert.equal(stopped,1);assert.equal(pending,null);
  for(const values of perKey){assert.equal(values.length,50);assert.ok(Math.max(...values.slice(1).map((value,index)=>value-values[index]))<205);}
  assert.equal(FRAME_MS,200);assert.equal(TICK_MS,100);
});
test('longblockedmainloop emits one latest framepass without catchup and stoppedloop stays stopped',()=>{
  let now=0,pending,passes=0;const stop=startRenderLoop(()=>passes++,{now:()=>now,setTimer:(fn,delay)=>{pending={fn,delay};return 1;},clearTimer:()=>{}});
  const first=pending.fn;now=5000;first();assert.equal(passes,1);assert.equal(pending.delay,100);
  const late=pending.fn;stop();now=10000;late();assert.equal(passes,1);
  assert.equal(marqueeOffset(100,'t1:1',5000),marqueeOffset(100,'t1:1',5000));
});
