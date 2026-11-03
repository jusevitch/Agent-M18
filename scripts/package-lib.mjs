import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

export const UUID='local.herdr.m18.integration';
export const DIRECTORY=UUID+'.sdPlugin';
export const ACTION=UUID+'.session';
export const PROFILE='Herdr Integration';
export const sha256=data=>createHash('sha256').update(data).digest('hex');
export const json=data=>Buffer.from(JSON.stringify(data,null,2)+'\n');
export function relativeName(name){return typeof name==='string'&&name.length>0&&!name.includes('\\')&&!name.includes('\0')&&!name.startsWith('/')&&!name.split('/').some(p=>!p||p==='.'||p==='..')&&!/^[A-Za-z]:/.test(name);}
export function regular(file){const info=fs.lstatSync(file);if(!info.isFile()||info.isSymbolicLink())throw Error('Expected ordinary file: '+file);return fs.readFileSync(file);}
export function noLinks(file){let current=path.resolve(file);for(;;){try{if(fs.lstatSync(current).isSymbolicLink())throw Error('Symlink/junction paths are not supported: '+current);}catch(error){if(error.code!=='ENOENT')throw error;}const parent=path.dirname(current);if(parent===current)break;current=parent;}return path.resolve(file);}
export function atomic(file,data,mode=0o600){noLinks(path.dirname(file));if(fs.existsSync(file))regular(file);const temp=path.join(path.dirname(file),'.herdr-'+randomUUID()+'.tmp');const fd=fs.openSync(temp,'wx',mode);try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}try{fs.renameSync(temp,file);}catch(error){fs.rmSync(temp,{force:true});throw error;}}
export function fileHashes(root,names){return Object.fromEntries([...names].sort().map(name=>{if(!relativeName(name))throw Error('Unsafe payload path');return [name,sha256(regular(path.join(root,name)))];}));}
export function walkFiles(root){const result=[];function visit(dir,prefix){for(const item of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const name=prefix+item.name,file=path.join(dir,item.name);if(item.isSymbolicLink())throw Error('Symlink in payload: '+name);if(item.isDirectory())visit(file,name+'/');else if(item.isFile())result.push(name);else throw Error('Special file in payload');}}visit(root,'');return result;}
export function verifyFiles(root,hashes,{extra=[]}={}){if(!hashes||typeof hashes!=='object'||Array.isArray(hashes))throw Error('Invalid file hash map');const expected=Object.keys(hashes).sort();if(!expected.length)throw Error('Empty payload');for(const name of expected){if(!relativeName(name)||!/^[a-f0-9]{64}$/.test(hashes[name]))throw Error('Invalid payload entry');if(sha256(regular(path.join(root,name)))!==hashes[name])throw Error('Payload hash mismatch: '+name);}const allowed=new Set([...expected,...extra]);for(const name of walkFiles(root))if(!allowed.has(name))throw Error('Unexpected payload file: '+name);return true;}

// Deterministic, uncompressed ZIP with fixed DOS time. No third-party archiver.
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
export function crc32(data){let crc=0xffffffff;for(const byte of data)crc=crcTable[(crc^byte)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
export function zip(entries){let offset=0;const chunks=[],directory=[];for(const [name,value]of Object.entries(entries).sort(([a],[b])=>a<b?-1:a>b?1:0)){if(!relativeName(name))throw Error('Unsafe ZIP path');const data=Buffer.from(value),filename=Buffer.from(name),crc=crc32(data),header=Buffer.alloc(30);header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt16LE(33,12);header.writeUInt32LE(crc,14);header.writeUInt32LE(data.length,18);header.writeUInt32LE(data.length,22);header.writeUInt16LE(filename.length,26);chunks.push(header,filename,data);const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt16LE(33,14);central.writeUInt32LE(crc,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(filename.length,28);central.writeUInt32LE((0o100644*65536)>>>0,38);central.writeUInt32LE(offset,42);directory.push(central,filename);offset+=header.length+filename.length+data.length;}
 const central=Buffer.concat(directory),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(directory.length/2,8);end.writeUInt16LE(directory.length/2,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...chunks,central,end]);}
