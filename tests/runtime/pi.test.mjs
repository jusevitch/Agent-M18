import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installReporting,osc} from '../../runtime/pi-state.mjs';
function setup(mode='tui'){
  const hooks={},states=[];
  installReporting({on:(event,fn)=>hooks[event]=fn},s=>states.push(s));
  const event=(type,data={})=>hooks[type]?.({type,...data},{mode});
  event('session_start');return {event,states};
}
test('explicit lifecycle outcomes, final settlement only, no tool error inference',()=>{
  const {event,states}=setup();event('agent_start');event('tool_execution_end',{isError:true});
  event('agent_before_settle',{outcome:'error'});assert.deepEqual(states,['idle','working']);
  event('agent_start');event('agent_before_settle',{outcome:'completed'});event('agent_settled');
  assert.equal(states.at(-1),'done');
  event('agent_start');event('agent_before_settle',{outcome:'error'});event('agent_settled');
  assert.equal(states.at(-1),'error');
});
test('nested blocking UI returns to real underlying state',()=>{
  const {event,states}=setup();event('agent_start');event('ui_prompt_start');event('ui_prompt_start');
  event('ui_prompt_end');assert.equal(states.at(-1),'blocked');event('ui_prompt_end');assert.equal(states.at(-1),'working');
  event('agent_before_settle',{outcome:'completed'});event('agent_settled');event('ui_prompt_start');event('ui_prompt_end');
  assert.equal(states.at(-1),'done');
});
test('cancellation, unknown settlement, shutdown and non-TUI are honest',()=>{
  const {event,states}=setup();event('agent_start');event('message_end',{message:{role:'assistant',stopReason:'aborted'}});event('agent_settled');
  assert.equal(states.at(-1),'idle');event('agent_start');event('agent_settled');assert.equal(states.at(-1),'clear');
  event('session_shutdown');assert.equal(states.at(-1),'clear');
  assert.deepEqual(setup('rpc').states,[]);assert.match(osc('blocked'),/state=blocked:app=pi:title=UGk=:kind=question/);
});
