import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';

export const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
export const defaultTokenPath = () => path.join(process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}`,
  'herdr-m18-integration-focus', 'authorization.json');
const monotonicUs = () => Number(process.hrtime.bigint() / 1000n);
function processIdentity(pid) {
  const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
  if (fields[0] === 'Z' || fields[0] === 'X' || !fields[19]) throw new Error('Dead process');
  const executable = fs.readlinkSync(`/proc/${pid}/exe`);
  if (executable.endsWith(' (deleted)')) throw new Error('Deleted executable');
  return {pid, startTime: fields[19], executable};
}
function privateDirectory(directory) {
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o700)
    throw new Error('Authorization directory must be an owned, non-symlink mode-0700 directory');
}
export function readLease(filename) {
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o600 || stat.size > 1024)
      throw new Error('Unsafe authorization file');
    const data = Buffer.alloc(1025), count = fs.readSync(fd, data, 0, data.length, 0);
    if (count > 1024) throw new Error('Oversized authorization file');
    return JSON.parse(data.subarray(0, count).toString('utf8'));
  } finally { fs.closeSync(fd); }
}
export class ActivationLease {
  constructor({filename = defaultTokenPath(), now = monotonicUs} = {}) {
    this.filename = filename;this.now = now;this.token = null;this.timer = null;
    this.identity = processIdentity(process.pid);
  }
  start() {
    this.stop();
    const directory = path.dirname(this.filename), parent = path.dirname(directory);
    privateDirectory(parent);
    try { fs.mkdirSync(directory, {mode: 0o700}); } catch (error) { if (error.code !== 'EEXIST') throw error; }
    privateDirectory(directory);
    try {
      const previous = readLease(this.filename), live = processIdentity(previous.pid);
      if (previous.startTime === live.startTime && previous.executable === live.executable &&
          previous.updatedUs <= this.now() && this.now() - previous.updatedUs <= 3000000)
        throw new Error('Another live bridge owns the activation lease');
    } catch (error) {
      if (!['ENOENT', 'ESRCH'].includes(error.code) && error.message !== 'Dead process') throw error;
    }
    this.token = randomBytes(32).toString('hex');
    try { this.refresh(); } catch (error) { this.token = null;throw error; }
    this.timer = setInterval(() => {
      try { this.refresh(); } catch { this.stop(); }
    }, 1000);
    this.timer.unref();
    return this.token;
  }
  refresh() {
    if (!this.token) return;
    const directory = path.dirname(this.filename);privateDirectory(directory);
    const temporary = path.join(directory, `.authorization-${process.pid}-${randomBytes(12).toString('hex')}`);
    let fd;
    try {
      fd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
      fs.writeFileSync(fd, JSON.stringify({...this.identity, token: this.token, updatedUs: this.now()}));
      fs.fsyncSync(fd);fs.closeSync(fd);fd = undefined;
      fs.renameSync(temporary, this.filename);
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
      try { fs.unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
  stop() {
    if (this.timer) clearInterval(this.timer);this.timer = null;
    const token = this.token;this.token = null;
    if (!token) return;
    try {
      const current = readLease(this.filename);
      if (current.token === token && current.pid === this.identity.pid && current.startTime === this.identity.startTime)
        fs.unlinkSync(this.filename);
    } catch { /* A missing/replaced file cannot authorize this revoked token. Expiry is the crash backstop. */ }
  }
}
