#!/usr/bin/python3
"""Fixed D-Bus client. The capability arrives only on stdin, never argv/environment."""
import json
import re
import sys
from gi.repository import Gio, GLib


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ('Activate', 'GetState'):
        raise ValueError('Fixed method required')
    token = sys.stdin.buffer.read(66)
    if not re.fullmatch(b'[0-9a-f]{64}\n?', token):
        raise ValueError('Invalid token')
    method = sys.argv[1]
    connection = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    signature = '(s)' if method == 'Activate' else '(sb)'
    reply = connection.call_sync('org.gnome.Shell', '/local/herdr/M18IntegrationFocus', 'local.herdr.M18IntegrationFocus',
        method, GLib.Variant('(s)', (token.decode().strip(),)), GLib.VariantType.new(signature),
        Gio.DBusCallFlags.NONE, 1800, None).unpack()
    result = {'result': reply[0]} if method == 'Activate' else {'state': reply[0], 'other_window_focused': reply[1]}
    print(json.dumps(result, separators=(',', ':')))


if __name__ == '__main__':
    try:
        main()
    except Exception:
        # Gio errors may include method arguments. Never echo them or the token.
        print('Activation transport failed', file=sys.stderr)
        raise SystemExit(1)
