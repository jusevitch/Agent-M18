import {spawn} from 'node:child_process';
import {labelCommand} from './platform.mjs';
export const LCD_SIZE=64, LABEL_VIEWPORT=58, MARQUEE_GAP=16, MARQUEE_SPEED=12;
export const FRAME_MS=200, TICK_MS=100, MAX_VISIBLE=15, MAX_BUFFERED_BYTES=256*1024, MAX_IMAGE_BYTES=96*1024, MAX_LABEL_BYTES=8192, CACHE_ENTRIES=128, CACHE_BYTES=4*1024*1024;
export const animates=state=>['working','done','blocked','error','idle','unknown'].includes(state);
export function marqueeOffset(width,identity,now,started=0){
  if(!(width>LABEL_VIEWPORT))return 0;
  // Stable identity phase; neither key slot nor sorting refresh resets it.
  let phase=0;for(const character of String(identity))phase=(Math.imul(phase,31)+character.codePointAt(0))>>>0;
  const cycle=width+MARQUEE_GAP;
  return Math.floor(Math.max(0,now-started)*MARQUEE_SPEED/1000+phase%cycle)%cycle;
}
export function renderLabelBatch(labels,{signal,spawnImpl=spawn,platform=process.platform,python}={}){
  return new Promise((resolve,reject)=>{
    let child,bytes=0,settled=false;const output=[];
    const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(error){child?.kill();reject(error);}else resolve(result);};
    const abort=()=>finish(new Error('Label rendering canceled'));
    const timer=setTimeout(()=>finish(new Error('Label rendering timeout')),5000);
    signal?.addEventListener('abort',abort,{once:true});
    try{
      if(signal?.aborted){abort();return;}
      const [command,args]=labelCommand(platform,python);
      child=spawnImpl(command,args,{stdio:['pipe','pipe','pipe'],windowsHide:true});
      child.on('error',()=>finish(new Error('Label renderer unavailable')));
      child.stdin.on('error',()=>finish(new Error('Label renderer input failed')));
      child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024)finish(new Error('Label output limit'));else output.push(chunk);});
      child.stderr.on('data',chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024)finish(new Error('Label output limit'));});
      child.on('close',code=>{
        if(code!==0){finish(new Error('Label renderer failed'));return;}
        try{
          const result=JSON.parse(Buffer.concat(output).toString('utf8'));
          if(!Array.isArray(result)||result.length!==labels.length)throw Error();
          for(let i=0;i<result.length;i++){
            const item=result[i];
            if(item.label!==labels[i])throw Error();
            if(item.error){if(!['label-too-long','label-raster-limit','invalid-label'].includes(item.error))throw Error();}
            else if(!Number.isInteger(item.width)||item.width<1||item.width>32768||!Number.isInteger(item.height)||item.height<1||item.height>15||typeof item.png!=='string'||item.png.length>21848||!/^[A-Za-z0-9+/]*={0,2}$/.test(item.png))throw Error();
          }
          finish(null,result);
        }catch{finish(new Error('Invalid label renderer reply'));}
      });
      child.stdin.end(JSON.stringify(labels));
    }catch{finish(new Error('Label renderer unavailable'));}
  });
}
export class LabelCache{
  constructor({render=renderLabelBatch,onChange=()=>{}}={}){this.render=render;this.onChange=onChange;this.cache=new Map();this.bytes=0;this.needed=[];this.job=null;this.running=false;this.generation=0;}
  get(label){const item=this.cache.get(label);if(item){this.cache.delete(label);this.cache.set(label,item);}return item?.value;}
  put(label,value){
    const previous=this.cache.get(label);if(previous){this.bytes-=previous.bytes;this.cache.delete(label);}
    const bytes=Buffer.byteLength(label)+Buffer.byteLength(value.png||'')+128;
    if(bytes>CACHE_BYTES)return;
    this.cache.set(label,{value,bytes});this.bytes+=bytes;
    while(this.cache.size>CACHE_ENTRIES||this.bytes>CACHE_BYTES){const first=this.cache.keys().next().value;this.bytes-=this.cache.get(first).bytes;this.cache.delete(first);}
  }
  ensure(labels){
    this.running=true;this.needed=[...new Set(labels)].slice(0,MAX_VISIBLE);
    for(const label of this.needed)if(Buffer.byteLength(label)>MAX_LABEL_BYTES)this.put(label,{label,error:'label-too-long'});
    this.pump();
  }
  pump(){
    if(!this.running||this.job)return;
    const labels=[];let inputBytes=2;
    for(const label of this.needed){
      if(this.cache.has(label)||Buffer.byteLength(label)>MAX_LABEL_BYTES)continue;
      const bytes=Buffer.byteLength(JSON.stringify(label))+1;
      if(inputBytes+bytes>140000)break;
      labels.push(label);inputBytes+=bytes;
    }
    if(!labels.length)return;
    const controller=new AbortController(),generation=this.generation;
    this.job=controller;
    this.render(labels,{signal:controller.signal}).then(results=>{
      if(generation!==this.generation)return;
      for(const item of results)this.put(item.label,item);
    },()=>{if(generation===this.generation)for(const label of labels)this.put(label,{label,error:'label-render-failed'});}).finally(()=>{
      if(generation!==this.generation)return;
      this.job=null;this.onChange();this.pump();
    });
  }
  stop(){
    this.running=false;this.needed=[];this.generation++;this.job?.abort();this.job=null;
    // Retry transient renderer failures only after an explicit lifecycle boundary.
    for(const [label,item]of this.cache)if(item.value.error==='label-render-failed'){this.bytes-=item.bytes;this.cache.delete(label);}
  }
  dispose(){this.stop();this.cache.clear();this.bytes=0;}
}

// The existing75images/s ceiling, enforced as15 reservations in every rolling200ms.
// Reservations count even failed sends, conservatively bounding retries as well.
export class ImageBudget {
  constructor(){this.sent=[];}
  select(candidates,now,buffered=0){
    if(!Number.isFinite(now))return [];
    this.sent=this.sent.filter(time=>now-time<FRAME_MS);
    if(buffered>=MAX_BUFFERED_BYTES)return [];
    const available=Math.max(0,Math.min(8,MAX_VISIBLE-this.sent.length));
    const selected=[...candidates].sort((a,b)=>Number(b.urgent)-Number(a.urgent)||(a.lastSent??-Infinity)-(b.lastSent??-Infinity)||a.index-b.index).slice(0,available);
    for(const unused of selected)this.sent.push(now);
    return selected;
  }
}

// One monotonic deadline and one timeout. Early wakeups wait the remainder;
// missed deadlines never replay frames or accumulate a catch-up queue.
export function startRenderLoop(callback,{now=()=>performance.now(),setTimer=setTimeout,clearTimer=clearTimeout}={}){
  let stopped=false,deadline=now()+TICK_MS,timer;
  const wake=()=>{
    if(stopped)return;
    const current=now();
    if(current<deadline){timer=setTimer(wake,Math.max(1,Math.ceil(deadline-current)));return;}
    callback(current);
    if(!stopped){deadline=now()+TICK_MS;timer=setTimer(wake,TICK_MS);}
  };
  timer=setTimer(wake,TICK_MS);
  return ()=>{stopped=true;clearTimer(timer);};
}
