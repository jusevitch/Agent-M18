import net from 'node:net';
import {EventEmitter} from 'node:events';
import {StringDecoder} from 'node:string_decoder';
import {validAddress,validRoute,validAlias,terminalIdentity} from './model.mjs';

// Plain JSON-RPC over the existing user socket. Never starts a core, never listens.
export function rpc(socketPath, method, params = {}, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    let buffer = '', settled = false, bytes = 0;
    const decoder=new StringDecoder('utf8');
    const finish = (error, value) => { if (settled) return; settled=true; socket.destroy(); error ? reject(error) : resolve(value); };
    socket.setTimeout(timeout, () => finish(new Error('Core request timed out')));
    socket.on('error', error => finish(error));
    socket.on('end', () => finish(new Error('Core connection ended')));
    socket.on('connect', () => socket.write(JSON.stringify({jsonrpc:'2.0',id:1,method,params})+'\n'));
    socket.on('data', chunk => {
      bytes+=chunk.length;
      if (bytes > 2e6) return finish(new Error('Core response too large'));
      buffer += decoder.write(chunk);
      const newline=buffer.indexOf('\n'); if (newline<0) return;
      try {const response=JSON.parse(buffer.slice(0,newline));
        if (response.error) return finish(new Error(response.error.message || 'Core request failed'));
        finish(null,response.result);
      } catch(error) {finish(error);}
    });
  });
}

// events.subscribe's initial response is a LOCAL cached mirror snapshot. Closing
// this one-shot socket drops its subscription; it never forwards a remote RPC.
export async function readTerminal(socketPath,address){
  if(!validRoute(address))throw new Error('Invalid terminal route');
  if(validAddress(address))return rpc(socketPath,'terminal.get',{terminal:address});
  const snapshot=await rpc(socketPath,'events.subscribe',{terminal:address});
  if(!Array.isArray(snapshot?.terminals))throw new Error('Invalid local mirror snapshot');
  return snapshot.terminals.find(t=>t.address===address)||null;
}

export const MACHINE_FRESH_MS=2500;
export class MachineRegistry {
  constructor(){this.machines=[];this.checked=-Infinity;this.valid=false;this.initialized=false;this.generations=new Map();this.required=new Set();this.confirmed=new Map();this.serial=0;}
  barrier(id){this.generations.set(id,++this.serial);this.required.add(id);}
  update(value,now){
    if(!Array.isArray(value?.machines)||value.machines.length>10000)throw new Error('Invalid machine list');
    const names=new Set(),ids=new Set(),machines=[];
    for(const m of value.machines){
      if(!validAlias(m.name)||typeof m.id!=='string'||!m.id||m.id.length>256||/[\x00-\x1f]/.test(m.id)||names.has(m.name)||ids.has(m.id))throw new Error('Ambiguous machine identity');
      names.add(m.name);ids.add(m.id);machines.push({name:m.name,id:m.id,state:m.state});
    }
    if(this.valid&&now-this.checked>=MACHINE_FRESH_MS)this.invalidate();
    const previousById=new Map(this.machines.map(m=>[m.id,m]));
    for(const m of machines){
      const previous=previousById.get(m.id);
      const wasConnected=this.valid&&previous?.state==='connected';
      if(previous&&wasConnected!==(m.state==='connected'))this.barrier(m.id);
      else if(!previous&&(this.initialized||m.state!=='connected'))this.barrier(m.id);
    }
    for(const id of this.generations.keys())if(!ids.has(id)){this.generations.delete(id);this.required.delete(id);}
    this.machines=machines;this.checked=now;this.valid=true;this.initialized=true;
  }
  invalidate(){if(this.valid)for(const m of this.machines)this.barrier(m.id);this.valid=false;}
  generation(settings){return this.generations.get(settings.machineId)||0;}
  needsEvidence(settings){return !!settings.machineId&&this.required.has(settings.machineId)&&this.confirmed.get(terminalIdentity(settings))!==this.generation(settings);}
  evidence(settings,generation,now){
    if(!this.connected(settings,now)||generation!==this.generation(settings))return;
    const key=terminalIdentity(settings);this.confirmed.delete(key);this.confirmed.set(key,generation);
    while(this.confirmed.size>256)this.confirmed.delete(this.confirmed.keys().next().value);
  }
  connected(settings,now){
    if(!settings.machineId)return validAddress(settings.terminal??settings.address);
    if(this.valid&&(now<this.checked||now-this.checked>=MACHINE_FRESH_MS))this.invalidate();
    const route=settings.terminal??settings.address;
    return this.valid&&now>=this.checked&&now-this.checked<MACHINE_FRESH_MS&&this.machines.some(m=>m.id===settings.machineId&&m.state==='connected'&&route===`${m.name}/${settings.terminalId}`);
  }
}

export class CoreWatch extends EventEmitter {
  constructor(socketPath,address) {
    super();
    if (!validRoute(address)) throw new Error('Only explicit terminal routes are supported');
    Object.assign(this,{socketPath,address,connected:false,terminal:null,seq:-1,stopped:false,generation:0});
  }
  start() {
    if (this.stopped) return;
    const generation=++this.generation;
    const socket=this.socket=net.createConnection(this.socketPath);
    let buffer='',bytes=0;
    const decoder=new StringDecoder('utf8');
    const lost=() => {
      if (generation!==this.generation || this.stopped) return;
      ++this.generation;
      this.connected=false; this.terminal=null; this.emit('change'); socket.destroy();
      this.retry=setTimeout(()=>this.start(),2000);
    };
    socket.setTimeout(35000,lost); // Core heartbeat is every 15 seconds.
    socket.on('error',lost); socket.on('close',lost);
    socket.on('connect',()=>socket.write(JSON.stringify({jsonrpc:'2.0',id:1,method:'events.subscribe',params:{terminal:this.address}})+'\n'));
    socket.on('data',chunk=>{
      bytes+=chunk.length;
      if (bytes>2e6) return lost();
      buffer+=decoder.write(chunk);
      let end;
      while((end=buffer.indexOf('\n'))>=0) {
        const line=buffer.slice(0,end);buffer=buffer.slice(end+1);bytes=Math.max(0,bytes-Buffer.byteLength(line)-1);
        try {this.receive(JSON.parse(line),generation);} catch {lost();return;}
      }
    });
  }
  receive(message,generation=this.generation) {
    if (generation!==this.generation) return;
    if (message.error) throw new Error('Subscription failed');
    const snapshot=message.result || (message.method==='missed' ? message.params : null);
    if (snapshot && Array.isArray(snapshot.terminals)) {
      this.seq=snapshot.seq;
      this.dirty=false;this.evidenceSeq=0;
      this.terminal=snapshot.terminals.find(t=>t.address===this.address) || null;
      this.connected=true;this.emit('change');return;
    }
    if (message.method==='event' && message.params.terminal===this.address && message.params.seq>this.seq) {
      this.seq=message.params.seq;
      if (message.params.type==='removed') {this.dirty=false;this.terminal=null;this.emit('change');return;}
      // Events can be patches. Fetch one authoritative record, serialized/coalesced.
      // Alias rename emits created/removed locally: those cannot prove fresh remote status.
      if(!validAddress(this.address)&&['status','turn','title','foreground','lost','finished'].includes(message.params.type))this.evidenceSeq=this.seq;
      this.dirty=true;this.refresh(generation);
    }
  }
  async refresh(generation) {
    if (this.fetching) return;
    this.fetching=true;
    let requestedSeq;
    try {
      while(this.dirty && generation===this.generation && !this.stopped) {
        this.dirty=false;
        requestedSeq=this.seq;
        const terminal=await readTerminal(this.socketPath,this.address);
        if(generation===this.generation && requestedSeq===this.seq) {this.terminal=terminal;this.connected=true;
          if(terminal&&this.evidenceSeq>0&&this.evidenceSeq<=requestedSeq){this.evidenceSeq=0;this.emit('evidence');}
          this.emit('change');}
      }
    } catch {
      if(generation===this.generation && requestedSeq===this.seq) {
        this.connected=false;this.terminal=null;this.emit('change');
        // Recover from a failed refresh via a new authoritative subscription,
        // even if the old subscription is still receiving heartbeats.
        this.socket?.destroy();
      }
    } finally {
      this.fetching=false;
      if(this.dirty && this.connected && !this.stopped)this.refresh(this.generation);
    }
  }
  stop() {this.stopped=true;++this.generation;clearTimeout(this.retry);this.socket?.destroy();this.connected=false;this.terminal=null;}
}
