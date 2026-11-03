import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const files=[];
function visit(dir){if(!fs.existsSync(dir))return;for(const item of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const file=path.join(dir,item.name);if(item.isDirectory())visit(file);else if(item.isFile()&&/(?:^test|[.-]test)\.mjs$/.test(item.name))files.push(file);}}
visit(fileURLToPath(new URL('../tests/',import.meta.url)));
if(!files.length)throw new Error('No tests found');
const result=spawnSync(process.execPath,['--test',...files],{stdio:'inherit'});
process.exit(result.status??1);
