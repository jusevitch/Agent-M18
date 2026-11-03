#!/usr/bin/env node
// Explicit invocation only. No model is run by installation or test suites.
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
const extension=fileURLToPath(new URL('./pi-herdr.ts',import.meta.url));
const args=process.argv.slice(2);
let command='pi',prefix=[];
// npm's Windows .cmd shim requires a shell. Instead accept its installed JS entry
// explicitly and run it with this Node, keeping every user argument as data.
if(args[0]==='--pi-entry'){
 const entry=args[1];args.splice(0,2);
 if(!entry||!path.isAbsolute(entry)||!fs.statSync(entry).isFile()||!/[.](?:mjs|cjs|js)$/.test(entry))throw Error('--pi-entry requires an absolute installed Pi JavaScript entry');
 command=process.execPath;prefix=[fs.realpathSync(entry)];
}else if(process.platform==='win32'){
 throw Error('On Windows use --pi-entry with the installed Pi JavaScript entry, or load pi-herdr.ts explicitly in Pi.');
}
const child=spawn(command,[...prefix,'--offline','--extension',extension,...args],{
 stdio:'inherit',env:{...process.env,HERDR_M18_REPORT:'1'},shell:false,
});
child.on('error',()=>{process.stderr.write('The existing Pi executable could not be started; check PATH.\n');process.exitCode=1;});
child.on('exit',code=>{process.exitCode=Number.isInteger(code)?code:1;});
