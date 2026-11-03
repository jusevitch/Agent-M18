#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {executable} from './install.mjs';
import {noLinks,json,regular,sha256} from './package-lib.mjs';

export function configure({app,consent=false,dryRun=false,configHome=process.env.XDG_CONFIG_HOME||path.join(os.homedir(),'.config')}={}){
 if(process.platform!=='linux')throw Error('GNOME helper configuration is Linux only');if(!consent)throw Error('Explicit --consent-shell-window-access is required; the optional extension can inspect and activate windows inside GNOME Shell');const binary=executable(app);const directory=noLinks(path.join(configHome,'herdr-m18-integration')),binding=path.join(directory,'activation.json'),receipt=path.join(directory,'binding-receipt.json');
 if(fs.existsSync(directory)){const info=fs.statSync(directory);if(!info.isDirectory()||info.uid!==process.getuid()||(info.mode&0o077))throw Error('Existing activation directory must be user-owned and mode0700');}for(const file of [binding,receipt]){noLinks(file);if(fs.existsSync(file))throw Error('Existing activation binding will not be overwritten');}
 if(dryRun)return {dryRun:true,executable:binary,binding,extensionInstalled:false};fs.mkdirSync(directory,{recursive:true,mode:0o700});const bytes=json({executable:binary});let created=false;try{fs.writeFileSync(binding,bytes,{flag:'wx',mode:0o600});created=true;fs.writeFileSync(receipt,json({schemaVersion:1,bindingHash:sha256(bytes)}),{flag:'wx',mode:0o600});}catch(error){if(created&&fs.existsSync(binding)&&sha256(regular(binding))===sha256(bytes))fs.unlinkSync(binding);throw error;}return {configured:true,binding,extensionInstalled:false,next:'Verify the separate extension archive, then explicitly install/enable it with GNOME tools; normal plugin installation never does this'};
}
export function remove({configHome=process.env.XDG_CONFIG_HOME||path.join(os.homedir(),'.config'),dryRun=false}={}){const directory=noLinks(path.join(configHome,'herdr-m18-integration')),binding=path.join(directory,'activation.json'),receipt=path.join(directory,'binding-receipt.json');const owned=JSON.parse(regular(receipt));if(owned.schemaVersion!==1||sha256(regular(binding))!==owned.bindingHash)throw Error('Activation binding changed; refusing removal');if(dryRun)return {dryRun:true,binding};fs.unlinkSync(binding);fs.unlinkSync(receipt);return {removed:true,extensionUninstalled:false};}
function main(){const argv=process.argv.slice(2),command=argv.shift(),opts={};while(argv.length){const key=argv.shift();if(key==='--consent-shell-window-access')opts.consent=true;else if(key==='--dry-run')opts.dryRun=true;else if(key==='--app')opts.app=argv.shift();else throw Error('Unknown option');}if(command==='configure')return configure(opts);if(command==='remove')return remove(opts);throw Error('Use configure --app /absolute/executable --consent-shell-window-access [--dry-run], or remove');}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{console.log(JSON.stringify(main(),null,2));}catch(error){console.error(error.message);process.exitCode=1;}
