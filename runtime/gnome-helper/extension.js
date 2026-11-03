import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {targetFor, belongsTo, authorized, activationPlan, sameIdentity,
  TOKEN_PATTERN, LEASE_US} from './policy.js';

const XML = `<node><interface name="local.herdr.M18IntegrationFocus">
  <method name="Activate"><arg type="s" direction="in" name="token"/><arg type="s" direction="out" name="result"/></method>
  <method name="GetState"><arg type="s" direction="in" name="token"/><arg type="s" direction="out" name="state"/><arg type="b" direction="out" name="other_window_focused"/></method>
</interface></node>`;
const decoder = new TextDecoder();
const ATTRS = 'standard::type,standard::size,unix::uid,unix::mode,unix::inode,unix::device';
const USER_ID = new Gio.Credentials().get_unix_user();
const ADMISSION_US = 100000; // One disk/proc/target inspection per 100 ms globally.
function info(file, nofollow = true) {
  return file.query_info(ATTRS, nofollow ? Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS : Gio.FileQueryInfoFlags.NONE, null);
}
function privateEntry(file, type, mode) {
  const value = info(file);
  if (value.get_file_type() !== type || value.get_attribute_uint32('unix::uid') !== USER_ID ||
      (value.get_attribute_uint32('unix::mode') & 0o777) !== mode) throw new Error('Unsafe authorization entry');
  return value;
}
function privateFileText(filename, expected) {
  const file = Gio.File.new_for_path(filename), stream = file.read(null);
  const matches = value => value.get_file_type() === Gio.FileType.REGULAR &&
    value.get_attribute_uint32('unix::uid') === USER_ID &&
    (value.get_attribute_uint32('unix::mode') & 0o777) === 0o600 && value.get_size() <= 1024 &&
    value.get_attribute_uint64('unix::inode') === expected.get_attribute_uint64('unix::inode') &&
    value.get_attribute_uint32('unix::device') === expected.get_attribute_uint32('unix::device');
  try {
    if (!matches(stream.query_info(ATTRS, null))) throw new Error('Changed authorization file');
    const bytes = stream.read_bytes(1025, null).get_data();
    if (bytes.length > 1024 || !matches(info(file))) throw new Error('Changed authorization path');
    return decoder.decode(bytes);
  } finally { stream.close(null); }
}
function readSmall(filename, limit) {
  const stream = Gio.File.new_for_path(filename).read(null);
  try {
    const bytes = stream.read_bytes(limit + 1, null).get_data();
    if (bytes.length > limit) throw new Error('Oversized entry');
    return decoder.decode(bytes);
  } finally { stream.close(null); }
}
function processIdentity(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return null;
  try {
    const stat = () => {
      const value = readSmall(`/proc/${pid}/stat`, 4096);
      const fields = value.slice(value.lastIndexOf(')') + 2).trim().split(/\s+/);
      if (!fields[19] || fields[0] === 'Z' || fields[0] === 'X') throw new Error('Dead process');
      return fields[19]; // Kernel starttime, field 22; comm may contain spaces/parentheses.
    };
    const startTime = stat(), executable = GLib.file_read_link(`/proc/${pid}/exe`);
    if (!executable.startsWith('/') || executable.endsWith(' (deleted)')) return null;
    const running = info(Gio.File.new_for_path(`/proc/${pid}/exe`), false);
    const disk = info(Gio.File.new_for_path(executable));
    if (disk.get_file_type() !== Gio.FileType.REGULAR ||
        disk.get_attribute_uint64('unix::inode') !== running.get_attribute_uint64('unix::inode') ||
        disk.get_attribute_uint32('unix::device') !== running.get_attribute_uint32('unix::device') || stat() !== startTime) return null;
    return {pid, startTime, executable, inode: String(running.get_attribute_uint64('unix::inode')),
      device: running.get_attribute_uint32('unix::device')};
  } catch { return null; }
}
export default class HerdrM18IntegrationFocus extends Extension {
  enable() {
    this._pending = new Map();this._lastAdmission = -Infinity;this._lastActivation = -Infinity;
    this._object = Gio.DBusExportedObject.wrapJSObject(XML, this);
    this._object.export(Gio.DBus.session, '/local/herdr/M18IntegrationFocus');
  }
  _locked() { return Main.sessionMode.isLocked || Main.sessionMode.isGreeter || Main.screenShield.locked; }
  _expectedExecutable() {
    try {
      const directory = GLib.build_filenamev([GLib.get_user_config_dir(), 'herdr-m18-integration']);
      privateEntry(Gio.File.new_for_path(directory), Gio.FileType.DIRECTORY, 0o700);
      const filename = GLib.build_filenamev([directory, 'activation.json']);
      const meta = privateEntry(Gio.File.new_for_path(filename), Gio.FileType.REGULAR, 0o600);
      const binding = JSON.parse(privateFileText(filename, meta));
      if (Object.keys(binding).length !== 1 || typeof binding.executable !== 'string' ||
          !binding.executable.startsWith('/') || /[\x00-\x1f]/.test(binding.executable)) return null;
      const executable = info(Gio.File.new_for_path(binding.executable));
      const owner = executable.get_attribute_uint32('unix::uid');
      if (executable.get_file_type() !== Gio.FileType.REGULAR || (owner !== USER_ID && owner !== 0) ||
          (executable.get_attribute_uint32('unix::mode') & 0o022)) return null;
      return binding.executable; // Must exactly equal the kernel's canonical /proc executable.
    } catch { return null; }
  }
  _target() {
    const expected = this._expectedExecutable();
    return targetFor(Shell.AppSystem.get_default(), Meta.WindowType.NORMAL, this._locked(),
      pid => { const value = processIdentity(pid); return value?.executable === expected ? value : null; },
      Meta.WindowClientType.WAYLAND, expected);
  }
  _lease() {
    try {
      const runtime = GLib.get_user_runtime_dir();
      privateEntry(Gio.File.new_for_path(runtime), Gio.FileType.DIRECTORY, 0o700);
      const directory = GLib.build_filenamev([runtime, 'herdr-m18-integration-focus']);
      privateEntry(Gio.File.new_for_path(directory), Gio.FileType.DIRECTORY, 0o700);
      const filename = GLib.build_filenamev([directory, 'authorization.json']);
      const meta = privateEntry(Gio.File.new_for_path(filename), Gio.FileType.REGULAR, 0o600);
      if (meta.get_size() > 1024) return null;
      const lease = JSON.parse(privateFileText(filename, meta)), now = GLib.get_monotonic_time();
      if (typeof lease.token !== 'string' || !TOKEN_PATTERN.test(lease.token) || !Number.isSafeInteger(lease.updatedUs) ||
          lease.updatedUs > now || now - lease.updatedUs > LEASE_US || typeof lease.startTime !== 'string') return null;
      const live = processIdentity(lease.pid);
      if (!live || live.startTime !== lease.startTime || live.executable !== lease.executable) return null;
      return lease;
    } catch { return null; }
  }
  _authorize(token) {
    if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return 'unauthorized';
    const now = GLib.get_monotonic_time();
    if (now - this._lastAdmission < ADMISSION_US) return 'rate-limited';
    this._lastAdmission = now;
    return authorized(token, this._lease()?.token) ? null : 'unauthorized';
  }
  _modal(window) {
    const seen = new Set();let modal = false;
    const visit = parent => {
      if (seen.has(parent)) return;
      if (seen.size >= 64) { modal = true; return; }
      seen.add(parent);
      parent.foreach_transient(child => {
        if (child.is_modal() || child.get_window_type() === Meta.WindowType.MODAL_DIALOG) modal = true;
        visit(child);return !modal;
      });
    };
    try { visit(window); } catch { return true; }
    return modal;
  }
  GetState(token) {
    const rejection = this._authorize(token);
    if (rejection) return [rejection, false];
    const target = this._target(), focused = global.display.focus_window;
    if (target.result !== 'ready') return [target.result, false];
    const active = belongsTo(focused, target.window);
    return [active ? 'active' : 'background', !!focused && !active];
  }
  ActivateAsync([token], invocation) {
    const reply = result => { try { invocation.return_value(new GLib.Variant('(s)', [result])); } catch { /* Caller disconnected. */ } };
    const rejection = this._authorize(token);
    if (rejection) { reply(rejection); return; }
    const target = this._target();
    const plan = activationPlan({token, expectedToken: token, target, focused: global.display.focus_window,
      modal: target.result === 'ready' && this._modal(target.window), pending: this._pending.size > 0,
      now: GLib.get_monotonic_time(), lastActivation: this._lastActivation});
    if (plan !== 'activate') { reply(plan); return; }
    this._lastActivation = GLib.get_monotonic_time();
    try {
      Main.activateWindow(target.window, global.get_current_time());
      const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => {
        this._pending.delete(id);
        const lease = this._lease(), current = this._target();
        const active = authorized(token, lease?.token) && current.result === 'ready' &&
          current.window === target.window && sameIdentity(current.identity, target.identity) &&
          belongsTo(global.display.focus_window, target.window);
        reply(active ? 'activated' : 'not-active');return GLib.SOURCE_REMOVE;
      });
      this._pending.set(id, invocation);
    } catch { reply('not-active'); }
  }
  disable() {
    for (const [id, invocation] of this._pending || []) {
      try { GLib.Source.remove(id); } catch { /* Continue cleanup after a stale source. */ }
      try { invocation.return_value(new GLib.Variant('(s)', ['disabled'])); } catch { /* Caller disconnected. */ }
    }
    this._pending?.clear();
    try { this._object?.unexport(); } finally { this._object = null; }
  }
}
