import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Pager,identity} from '../../runtime/pager.mjs';
const sessions=n=>Array.from({length:n},(_,i)=>({address:'t'+(i+1).toString(36),created_ms:i+1,spaceName:'Space',terminalName:`Agent ${String(i+1).padStart(5,'0')}`}));
test('31 lexically sorted sessions span three pages with clamped boundaries and empty slots',()=>{
  const p=new Pager();p.update(sessions(31).reverse());assert.equal(p.pages,3);assert.equal(p.visible.length,15);
  p.move(-1);assert.equal(p.page,0);p.move(1);assert.equal(p.at(0).created_ms,16);
  p.move(1);assert.equal(p.visible.length,1);assert.equal(p.at(1),undefined);p.move(1);assert.equal(p.page,2);
});
test('rename/add/remove/replacement and old saved order all recompute lexical pages',()=>{
  const p=new Pager(['obsolete:1']);p.update(sessions(31));const original=p.order.slice();p.update(sessions(31).reverse());assert.deepEqual(p.order,original);
  p.move(2);p.update(sessions(2));assert.equal(p.page,0);
  p.update([{...sessions(2)[0],created_ms:900},sessions(2)[1]]);assert.deepEqual(p.order,['t1:900','t2:2']);
  p.update([{...sessions(2)[0],terminalName:'Zebra'},sessions(2)[1]]);assert.deepEqual(p.order,['t2:2','t1:1']);
  const q=new Pager(p.order.reverse());q.update(p.items.reverse());assert.deepEqual(q.order,['t2:2','t1:1']);
  p.update([]);assert.equal(p.pages,1);assert.equal(p.at(0),undefined);
});
test('10,001 sessions retain15 visible work and deterministic final page',()=>{
  const p=new Pager();p.update(sessions(10001));assert.equal(p.pages,667);p.move(666);assert.equal(p.visible.length,11);
  assert.equal(identity(p.at(10)),'t7pt:10001');
});
