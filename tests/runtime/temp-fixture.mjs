import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const work=fileURLToPath(new URL('../../.work/',import.meta.url));
export function temporaryFixture(prefix){
 fs.mkdirSync(work,{recursive:true,mode:0o700});
 return fs.mkdtempSync(path.join(work,prefix));
}
