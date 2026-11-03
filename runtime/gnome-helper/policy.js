// Pure policy. The caller must provide a kernel-backed executable resolver.
export const APP_ID = 'herdr-app.desktop';
export const COOLDOWN_US = 250000;
export const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
export const LEASE_US = 3000000;

export function authorized(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' ||
      !TOKEN_PATTERN.test(provided) || !TOKEN_PATTERN.test(expected)) return false;
  // Fixed 64-character work after validation; JavaScript is not constant-time.
  let mismatch = 0;
  for (let i = 0; i < 64; i++) mismatch |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}
export function targetFor(appSystem, normalType, locked, resolveExecutable = () => null, waylandType = undefined, expectedExecutable = null) {
  if (locked) return {result: 'locked'};
  try {
    if (typeof expectedExecutable !== 'string' || !expectedExecutable.startsWith('/')) return {result: 'missing'};
    const app = appSystem.lookup_app(APP_ID);
    if (!app || app.get_id() !== APP_ID || waylandType === undefined) return {result: 'missing'};
    const verified = [];
    for (const window of app.get_windows()) {
      if (window.get_window_type() !== normalType || window.get_client_type() !== waylandType) continue;
      const identity = resolveExecutable(window.get_pid());
      if (identity?.executable === expectedExecutable && identity.pid === window.get_pid() && identity.startTime)
        verified.push({window, identity});
    }
    if (verified.length !== 1) return {result: verified.length ? 'ambiguous' : 'missing'};
    return {result: 'ready', ...verified[0]};
  } catch { return {result: 'missing'}; }
}
export function belongsTo(focused, target) {
  const seen = new Set();
  try {
    for (let i = 0; focused && i < 16 && !seen.has(focused); i++, focused = focused.get_transient_for()) {
      if (focused === target) return true;
      seen.add(focused);
    }
  } catch { /* An unmanaged window is not proof of focus. */ }
  return false;
}
export function sameIdentity(a, b) {
  return !!a && !!b && a.pid === b.pid && a.startTime === b.startTime &&
    a.executable === b.executable && a.inode === b.inode && a.device === b.device;
}
export function activationPlan({token, expectedToken, target, focused, modal = false,
  pending = false, now, lastActivation = -Infinity}) {
  if (!authorized(token, expectedToken)) return 'unauthorized';
  if (target.result !== 'ready') return target.result;
  if (belongsTo(focused, target.window)) return 'already-active';
  if (modal) return 'modal';
  if (pending) return 'busy';
  if (!Number.isFinite(now) || now - lastActivation < COOLDOWN_US) return 'cooldown';
  return 'activate';
}
