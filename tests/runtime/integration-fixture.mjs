import {temporaryFixture} from './temp-fixture.mjs';
// Isolated synthetic integration: real plugin + fake app/core/OpenDeck transports.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),runtime=path.resolve(root,'../../runtime'),tmp=temporaryFixture('runtime-it-');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<150;i++){if(fn())return;await sleep(40);}throw new Error('Timed out');}
let records=Array.from({length:31},(_,i)=>({address:'t'+(i+1).toString(36),created_ms:i+1,state:'live',reported:true,status:{state:i%2?'working':'done'}}));
function writeApp(){fs.writeFileSync(path.join(tmp,'app.json'),JSON.stringify({spaces:[{name:'Synthetic',machine:null,tabs:[{name:'Agents',terminals:records.map(t=>({terminal:t.address,status:t.status.state,sub_agents:[]}))}]},{name:'Excluded remote',machine:'not-local',tabs:[{terminals:[{terminal:'remote/t1'}]}]}]}));}
writeApp();
const fakeApp=path.join(tmp,'fake-app');
fs.writeFileSync(fakeApp,`#!/usr/bin/python3\nimport sys,pathlib\np=pathlib.Path(__file__).parent\nif sys.argv[1:]==['ls']: print((p/'app.json').read_text())\nelif sys.argv[1:3]==['do','agent.focus']:\n with (p/'focus.log').open('a') as f:f.write(sys.argv[-1]+'\\n')\n`);fs.chmodSync(fakeApp,0o700);
for(const name of JSON.parse(fs.readFileSync(path.join(runtime,'files.json'),'utf8')))fs.copyFileSync(path.join(runtime,name),path.join(tmp,name));
fs.writeFileSync(path.join(tmp,'device.json'),JSON.stringify({selected_profile:'Herdr Sessions'}));
fs.writeFileSync(path.join(tmp,'runtime-config.json'),JSON.stringify({schemaVersion:1,activationMode:'select-only',app:fakeApp,coreSocket:path.join(tmp,'core.sock'),device:'test',deviceProfile:path.join(tmp,'device.json')}));
const sockets=new Set();
const server=net.createServer(s=>{
  sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>{});let buffer='';
  s.on('data',chunk=>{buffer+=chunk;let end;while((end=buffer.indexOf('\n'))>=0){const msg=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
    if(msg.method==='machine.list'){s.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result:{machines:[]}})+'\n');continue;}
    assert.match(msg.params.terminal,/^t[0-9a-z]+$/);const t=records.find(t=>t.address===msg.params.terminal);
    const result=msg.method==='events.subscribe'?{seq:1,terminals:t?[t]:[]}:t;
    s.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result})+'\n');
  }});
});
await new Promise(r=>server.listen(path.join(tmp,'core.sock'),r));

let ws;
class FakeWebSocket extends EventTarget{
  static OPEN=1;readyState=1;sent=[];
  constructor(){super();ws=this;queueMicrotask(()=>this.dispatchEvent(new Event('open')));}
  send(data){this.sent.push(JSON.parse(data));}
  close(){}
  receive(data){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(data)}));}
}
globalThis.WebSocket=FakeWebSocket;
process.argv=['node','plugin','-port','1','-pluginUUID','local.herdr.m18.integration.sdPlugin'];
const event=(event,index,payload={})=>ws.receive({event,action:'local.herdr.m18.integration.session',context:`test.Herdr Sessions.Keypad.${index}.0`,payload});
const imageCount=index=>ws.sent.filter(message=>message.event==='setImage'&&message.context===`test.Herdr Sessions.Keypad.${index}.0`).length;
const status=()=>JSON.parse(fs.readFileSync(path.join(tmp,'runtime-status.json'),'utf8'));
try{
  await import(pathToFileURL(path.join(tmp,'plugin.mjs')));
  event('didReceiveSettings',99,{settings:{terminal:'tzzz',created_ms:1}});
  // OpenDeck reload replays willAppear for inactive profiles too.
  ws.receive({event:'willAppear',action:'local.herdr.m18.integration.session',context:'test.Manual.Keypad.0.0',payload:{settings:{terminal:'tzzz',created_ms:1}}});
  for(let i=0;i<15;i++)event('willAppear',i,{settings:{pageRole:'slot',slot:i}});
  event('willAppear',15,{settings:{pageRole:'prev'}});event('willAppear',17,{settings:{pageRole:'next'}});
  ws.receive({event:'didReceiveDeepLink',payload:{url:'openaction://plugins/message/local.herdr.m18.integration.sdPlugin/start'}});
  await until(()=>status().sessionCount===31&&status().watchCount===15);
  assert.equal(status().instances.length,17);
  assert.equal(typeof status().instanceId,'string');
  assert.equal(status().pages,3);
  const beforePage2=imageCount(0);event('keyDown',17);await until(()=>status().page===2&&status().instances[0].state==='working'&&imageCount(0)>beforePage2);
  assert.equal(status().instances[0].terminal,'tg');event('keyDown',0);
  await until(()=>fs.existsSync(path.join(tmp,'focus.log')));assert.equal(fs.readFileSync(path.join(tmp,'focus.log'),'utf8').trim(),'tg');
  const beforePage3=imageCount(0);event('keyDown',17);await until(()=>status().page===3&&status().watchCount===1&&status().instances[0].state==='done'&&imageCount(0)>beforePage3);
  assert.equal(status().instances[0].terminal,'tv');assert.equal(status().instances[1].terminal,'');
  event('keyDown',17);assert.equal(status().page,3);
  // A pending click must not select a session from a page that was just left.
  event('keyDown',0);event('keyDown',15);await sleep(350);
  assert.equal(fs.readFileSync(path.join(tmp,'focus.log'),'utf8').trim(),'tg');
  for(const s of sockets)s.destroy();await until(()=>status().instances[0].state==='disconnected');
  await until(()=>status().instances[0].state==='working');
  records=records.slice(0,2);writeApp();await until(()=>status().sessionCount===2&&status().page===1&&status().watchCount===2);
  assert.equal(status().instances[0].terminal,'t1');
  // Same address with a new epoch remains lexically sorted but binds a fresh identity.
  records[0]={...records[0],created_ms:999};writeApp();await until(()=>status().instances[0].terminal==='t1'&&status().instances[0].state==='done'&&status().instances[0].created_ms===999);
  assert.equal(status().instances[0].created_ms,999);
  ws.receive({event:'didReceiveDeepLink',payload:{url:'openaction://plugins/message/local.herdr.m18.integration.sdPlugin/stop'}});
  await until(()=>status().watchCount===0);assert.equal(status().instances[0].state,'stopped');

  ws.receive({event:'didReceiveDeepLink',payload:{url:'openaction://plugins/message/local.herdr.m18.integration.sdPlugin/start'}});
  await until(()=>status().enabled);

  ws.receive({event:'didReceiveDeepLink',payload:{url:'openaction://plugins/message/local.herdr.m18.integration.sdPlugin/stop'}});
  await until(()=>!status().enabled);
  const result={synthetic:true,sessions:31,pages:3,checks:['15 visible subscriptions','next/previous/clamp','empty slots','exact focus tg','page-change cancels pending focus','disconnect/reconnect','remove and page overflow','address replacement epoch','stop','select-only portable activation mode'],physical_verified:false};

  console.log('PASS:',JSON.stringify(result));
}finally{
  for(const s of sockets)s.destroy();server.close();fs.rmSync(tmp,{recursive:true,force:true});
}
process.exit(0);
