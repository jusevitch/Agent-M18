import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const SCHEMA_VERSION=1;
const clean=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!/[\x00-\x1f]/.test(value);
export function validateConfig(value,{platform=process.platform,filesystem=fs}={}){
  if(!value||value.schemaVersion!==SCHEMA_VERSION)throw new Error('runtime-config.json schemaVersion must be 1');
  if(!['linux','darwin','win32'].includes(platform))throw new Error('Unsupported platform');
  const paths=platform==='win32'?path.win32:path.posix;
  for(const key of ['app','deviceProfile'])if(!clean(value[key])||!paths.isAbsolute(value[key]))throw new Error(`${key} must be an absolute path`);
  if(!clean(value.device)||/[\\/]/.test(value.device))throw new Error('Invalid OpenDeck device ID');
  if(!clean(value.coreSocket)||!(platform==='win32'?/^\\\\\.\\pipe\\[^\\]+$/.test(value.coreSocket):path.posix.isAbsolute(value.coreSocket)))throw new Error('Invalid local core endpoint');
  const activationMode=value.activationMode??'select-only';
  if(!['select-only','native','gnome-shell-helper'].includes(activationMode)||
      (activationMode==='native'&&platform==='linux')||(activationMode==='gnome-shell-helper'&&platform!=='linux'))throw new Error('Activation mode is unavailable on this platform');
  if(value.python!==undefined&&(!clean(value.python)||!paths.isAbsolute(value.python)))throw new Error('python must be an absolute path');
  const app=filesystem.realpathSync(value.app),stat=filesystem.statSync(app);
  if(!stat.isFile())throw new Error('Herdr app must be an existing executable file');
  if(platform!=='win32'){
    if(!(stat.mode&0o111)||(stat.mode&0o022))throw new Error('Herdr executable must be executable and not group/world writable');
    if(stat.uid!==0&&stat.uid!==process.getuid())throw new Error('Herdr executable must be owned by this user or root');
  }
  return {...value,app,activationMode};
}

// Pinned Herdr core 0.1.16 endpoint rules. A config.toml socket override is supplied
// explicitly by the installer/user; this function does not parse arbitrary TOML.
export function defaultCoreSocket({platform=process.platform,env=process.env,home=os.homedir(),filesystem=fs,uid=typeof process.getuid==='function'?process.getuid():null}={}){
  const session=(env.HC_SESSION||'').trim()||'default';
  if(session==='.'||session==='..'||/[\x00-\x1f\x7f-\x9f/\\:*?"<>|]/.test(session))throw Error('Invalid HC_SESSION');
  if(env.HC_SOCKET)return env.HC_SOCKET;
  if(platform==='win32')return `\\\\.\\pipe\\herdr-core-${(env.USERNAME||'').replace(/[^a-zA-Z0-9]/g,'')}-${session}.sock`;
  if(!['linux','darwin'].includes(platform))throw Error('Unsupported platform');
  let runtime=env.XDG_RUNTIME_DIR;
  if(!runtime&&Number.isInteger(uid)){
    const candidate=`/run/user/${uid}`;
    try{if(filesystem.statSync(candidate).isDirectory())runtime=candidate;}catch{}
  }
  return runtime?path.posix.join(runtime,'herdr-core',session+'.sock'):
    path.posix.join(env.XDG_STATE_HOME||path.posix.join(home,'.local','state'),'herdr-core',session,session+'.sock');
}
