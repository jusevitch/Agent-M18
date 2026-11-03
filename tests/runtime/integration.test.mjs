import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('31-session actual plugin synthetic app/core/OpenDeck lifecycle',{skip:process.platform!=='linux'},()=>{
 const result=spawnSync(process.execPath,[fileURLToPath(new URL('./integration-fixture.mjs',import.meta.url))],{encoding:'utf8',timeout:20000,maxBuffer:1024*1024});
 assert.equal(result.status,0,result.stdout+result.stderr);assert.match(result.stdout,/PASS:/);
});
