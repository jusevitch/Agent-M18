import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSvg,localAppTerminals,lexical,viewState} from '../../runtime/model.mjs';
import {Pager} from '../../runtime/pager.mjs';
import {renderLabelBatch,LabelCache,marqueeOffset,LABEL_VIEWPORT,FRAME_MS,CACHE_BYTES,CACHE_ENTRIES} from '../../runtime/ui.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('actual Pango raster metrics distinguish glyph widths and render Unicode plain text',async()=>{
  const labels=['iiiiiiii','WWWWWWWW','e\u0301 / 東京 🧪','<b>plain & text</b>','A\0B','Valid name'];
  const result=await renderLabelBatch(labels);
  assert.ok(result[0].width<LABEL_VIEWPORT);assert.ok(result[1].width>LABEL_VIEWPORT);
  for(const index of [0,1,2,3,5]){
    const art=result[index],bytes=Buffer.from(art.png,'base64');
    assert.equal(bytes.readUInt32BE(16),art.width);assert.equal(bytes.readUInt32BE(20),art.height);
    assert.ok(art.height<=15);assert.ok(bytes.length<=16384);
  }
  assert.equal(result[4].error,'invalid-label');assert.equal(result[5].label,'Valid name');
});
test('64px artwork has no footer and retains full supported escaped labels',async()=>{
  const label='Full space / <full tab name, not shortened> 🧪';
  const [labelArt]=await renderLabelBatch([label]);
  const svg=renderSvg('done',label,0,{labelArt,offset:12});
  assert.match(svg,/width="64" height="64" viewBox="0 0 64 64"/);
  assert.match(svg,/Full space \/ &lt;full tab name, not shortened&gt; 🧪/);
  assert.equal((svg.match(/<image /g)||[]).length,2);
  assert.doesNotMatch(svg,/1\/1|t10|y="132"|font-size="11"/);
  assert.notEqual(renderSvg('working','Short',0),renderSvg('working','Short',1));
  assert.equal(renderSvg('done','Short',0),renderSvg('done','Short',1));
  const oversized=renderSvg('done','x'.repeat(1000000));assert.ok(oversized.length<3000);assert.match(oversized,/NAME LIMIT/);
});
test('marquee wraps with gap, is static below measured threshold and uses stable identity',()=>{
  assert.equal(marqueeOffset(58,'t1:1',5000),0);
  const width=100,identity='t1:1',period=(width+16)/12*1000;
  assert.equal(marqueeOffset(width,identity,1000),marqueeOffset(width,identity,1000+period));
  assert.equal(marqueeOffset(width,identity,1200),marqueeOffset(width,identity,1200));
  assert.notEqual(marqueeOffset(width,identity,1200),marqueeOffset(width,'t2:1',1200));
  assert.equal(FRAME_MS,200);
});
test('cache batches visible misses once and remains bounded; Stop cancels pending renderer',async()=>{
  let calls=0,signal;
  const cache=new LabelCache({render:async(labels,options)=>{calls++;signal=options.signal;return labels.map(label=>({label,width:5,height:10,png:'AAAA'}));}});
  cache.ensure(['one','two']);await tick();cache.ensure(['one','two']);await tick();assert.equal(calls,1);
  for(let index=0;index<300;index++)cache.put(String(index),{label:String(index),width:100,height:10,png:'A'.repeat(21848)});
  assert.ok(cache.cache.size<=CACHE_ENTRIES);assert.ok(cache.bytes<=CACHE_BYTES);
  cache.stop();assert.equal(cache.job,null);assert.equal(cache.running,false);
  const pending=new LabelCache({render:(_labels,options)=>{signal=options.signal;return new Promise(()=>{});}});
  pending.ensure(['pending']);pending.stop();assert.ok(signal.aborted);assert.equal(pending.job,null);
  cache.dispose();assert.equal(cache.cache.size,0);
});
test('space then named terminal/tab then unique identity comparator handles Unicode and renames',()=>{
  const tree={spaces:[{name:'B',tabs:[{name:'A',terminals:[{terminal:'t1',name:null}]}]},
    {name:'A',tabs:[{name:'Z',terminals:[{terminal:'t2',name:'Alpha'},{terminal:'t3',name:'   '}]}]}]};
  const records=localAppTerminals(tree);assert.equal(records[2].terminalName,'Z');assert.equal(records[1].label,'A / Z');
  const pager=new Pager();pager.update(records.map((item,index)=>({...item,created_ms:index+1})));
  assert.deepEqual(pager.items.map(t=>t.address),['t2','t3','t1']);
  assert.equal(lexical('é','e\u0301'),0);assert.ok(lexical('10','2')<0);assert.ok(lexical('\uE000','𐀀')<0);
});
test('every new explicit state preempts DONE; unchanged DONE has no invented timer',()=>{
  const base={enabled:true,connected:true,address:'t1',created:1,terminal:{created_ms:1,state:'live',reported:true,status:{state:'done'}}};
  assert.equal(viewState(base),'done');assert.equal(viewState({...base,appState:'idle'}),'idle');
  for(const state of ['working','blocked','error','idle'])assert.equal(viewState({...base,terminal:{...base.terminal,status:{state}}}),state);
  assert.equal(viewState({...base,connected:false}),'disconnected');
});
