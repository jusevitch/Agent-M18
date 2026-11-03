import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {ActivationLease} from './activation-auth.mjs';
import {activateHerdr} from './activation.mjs';

export const instanceId=randomUUID();
export const startedAt=new Date().toISOString();
const nativeScript=name=>fileURLToPath(new URL('./'+name,import.meta.url));
export function labelCommand(platform=process.platform,python='/usr/bin/python3'){
  if(platform==='linux')return [python,[nativeScript('label-render.py')]];
  if(platform==='darwin')return ['/usr/bin/osascript',['-l','JavaScript',nativeScript('label-macos.js')]];
  if(platform==='win32')return [path.win32.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-File',nativeScript('label-windows.ps1')]];
  throw new Error('Unsupported label platform');
}
class NoLease {
  token=null;
  identity={startTime:instanceId,executable:fs.realpathSync(process.execPath)};
  start(){} stop(){}
}
export function nativeActivation(app,{platform=process.platform,spawnImpl=spawn}={}){
  if(!['darwin','win32'].includes(platform))return Promise.reject(new Error('Native activation unsupported'));
  const [command,args]=platform==='darwin'?['/usr/bin/osascript',['-l','JavaScript',nativeScript('activate-macos.js')]]:
    [path.win32.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-File',nativeScript('activate-windows.ps1')]];
  return new Promise((resolve,reject)=>{
    let child,output='',size=0,settled=false;
    const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);if(error){child?.kill();reject(error);}else resolve(result);};
    const timer=setTimeout(()=>finish(new Error('Native activation timed out')),3000);
    try{
      child=spawnImpl(command,args,{stdio:['pipe','pipe','pipe'],windowsHide:true});
      child.on('error',()=>finish(new Error('Native activation unavailable')));child.stdin.on('error',()=>finish(new Error('Native activation input failed')));
      child.stdout.on('data',chunk=>{size+=chunk.length;if(size>4096)finish(new Error('Oversized activation reply'));else output+=chunk.toString('utf8');});
      child.stderr.on('data',chunk=>{size+=chunk.length;if(size>4096)finish(new Error('Oversized activation reply'));});
      child.on('close',code=>{try{if(code!==0)throw Error();const reply=JSON.parse(output);if(Object.keys(reply).length!==1||!['activated','already-active','not-active','missing','ambiguous'].includes(reply.result))throw Error();if(!['activated','already-active'].includes(reply.result))throw Error();finish(null,reply.result);}catch{finish(new Error('Native foreground activation was not confirmed'));}});
      child.stdin.end(JSON.stringify({executable:app}));
    }catch{finish(new Error('Native activation unavailable'));}
  });
}
export function activationAdapter(config,{platform=process.platform}={}){
  if(config.activationMode==='gnome-shell-helper'){
    if(platform!=='linux')throw new Error('GNOME activation requires Linux');
    const lease=new ActivationLease();
    return {lease,activate:()=>activateHerdr(lease.token,{python:config.python||'/usr/bin/python3'})};
  }
  const lease=new NoLease();
  if(config.activationMode==='native')return {lease,activate:()=>nativeActivation(config.app,{platform})};
  return {lease,activate:async()=> 'selected-only'};
}
