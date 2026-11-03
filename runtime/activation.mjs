import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {TOKEN_PATTERN} from './activation-auth.mjs';
export const ACTIVATION_CLIENT = fileURLToPath(new URL('./activation-client.py', import.meta.url));
const RESULTS = new Set(['activated', 'already-active', 'unauthorized', 'rate-limited', 'locked', 'missing',
  'ambiguous', 'modal', 'busy', 'cooldown', 'not-active', 'disabled']);

export function requestActivation(token, {spawnImpl = spawn, python = '/usr/bin/python3'} = {}) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return Promise.reject(new Error('GNOME foreground activation: unauthorized'));
  return new Promise((resolve, reject) => {
    let child, stdout = '', bytes = 0, settled = false;
    const finish = (error, result) => {
      if (settled) return;settled = true;clearTimeout(timer);
      if (error) { child?.kill();reject(error); } else resolve(result);
    };
    const timer = setTimeout(() => finish(new Error('GNOME foreground activation: timeout')), 2000);
    try {
      child = spawnImpl(python, [ACTIVATION_CLIENT, 'Activate'], {stdio: ['pipe', 'pipe', 'pipe']});
      child.on('error', () => finish(new Error('GNOME foreground activation: transport-failed')));
      child.stdin.on('error', () => finish(new Error('GNOME foreground activation: transport-failed')));
      child.stdout.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 4096) finish(new Error('GNOME foreground activation: oversized-reply'));
        else stdout += chunk.toString('utf8');
      });
      child.stderr.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 4096) finish(new Error('GNOME foreground activation: oversized-reply'));
      });
      child.on('close', code => {
        if (code !== 0) { finish(new Error('GNOME foreground activation: transport-failed'));return; }
        try {
          const reply = JSON.parse(stdout);
          if (!reply || Object.keys(reply).length !== 1 || !RESULTS.has(reply.result)) throw new Error();
          finish(null, reply.result);
        } catch { finish(new Error('GNOME foreground activation: invalid-reply')); }
      });
      child.stdin.end(token + '\n');
    } catch { finish(new Error('GNOME foreground activation: transport-failed')); }
  });
}
export async function activateHerdr(token, options) {
  const result = await requestActivation(token, options);
  if (result !== 'activated' && result !== 'already-active') throw new Error(`GNOME foreground activation: ${result}`);
  return result;
}
