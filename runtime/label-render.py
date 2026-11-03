#!/usr/bin/python3
"""Plain labels rendered once with installed native Pango/Cairo; no new dependencies."""
import base64
import ctypes as C
import ctypes.util
import json
import math
import sys

MAX_LABEL_BYTES = 8192
MAX_WIDTH = 32768
MAX_HEIGHT = 32
MAX_PNG_BYTES = 16384
MAX_INPUT = 150000


def library(name):
    return C.CDLL(ctypes.util.find_library(name))


def bind(lib, name, result, *arguments):
    function = getattr(lib, name)
    function.restype, function.argtypes = result, arguments
    return function


cairo, pango, pc, gobject = [library(name) for name in ('cairo', 'pango-1.0', 'pangocairo-1.0', 'gobject-2.0')]
P, I, D = C.c_void_p, C.c_int, C.c_double
surface_new = bind(cairo, 'cairo_image_surface_create', P, I, I, I)
surface_free = bind(cairo, 'cairo_surface_destroy', None, P)
context_new = bind(cairo, 'cairo_create', P, P)
context_free = bind(cairo, 'cairo_destroy', None, P)
set_color = bind(cairo, 'cairo_set_source_rgba', None, P, D, D, D, D)
move_to = bind(cairo, 'cairo_move_to', None, P, D, D)
scale_context = bind(cairo, 'cairo_scale', None, P, D, D)
font_options_new = bind(cairo, 'cairo_font_options_create', P)
font_options_aa = bind(cairo, 'cairo_font_options_set_antialias', None, P, I)
set_font_options = bind(cairo, 'cairo_set_font_options', None, P, P)
font_options_free = bind(cairo, 'cairo_font_options_destroy', None, P)
layout_new = bind(pc, 'pango_cairo_create_layout', P, P)
layout_draw = bind(pc, 'pango_cairo_show_layout', None, P, P)
layout_update = bind(pc, 'pango_cairo_update_layout', None, P, P)
set_text = bind(pango, 'pango_layout_set_text', None, P, C.c_char_p, I)
set_paragraph = bind(pango, 'pango_layout_set_single_paragraph_mode', None, P, I)
font_new = bind(pango, 'pango_font_description_from_string', P, C.c_char_p)
font_size = bind(pango, 'pango_font_description_set_absolute_size', None, P, D)
font_free = bind(pango, 'pango_font_description_free', None, P)
set_font = bind(pango, 'pango_layout_set_font_description', None, P, P)
unref = bind(gobject, 'g_object_unref', None, P)


class Rectangle(C.Structure):
    _fields_ = [('x', I), ('y', I), ('width', I), ('height', I)]


extents = bind(pango, 'pango_layout_get_pixel_extents', None, P, C.POINTER(Rectangle), C.POINTER(Rectangle))
Write = C.CFUNCTYPE(I, P, C.POINTER(C.c_ubyte), C.c_uint)
write_png = bind(cairo, 'cairo_surface_write_to_png_stream', I, P, Write, P)


def render(label):
    if not isinstance(label, str):
        return {'label': label, 'error': 'invalid-label'}
    try:
        encoded = label.encode('utf-8')
    except UnicodeError:
        return {'label': label, 'error': 'invalid-label'}
    if any(ord(character) < 32 and character not in '\r\n\t' for character in label):
        return {'label': label, 'error': 'invalid-label'}
    if len(encoded) > MAX_LABEL_BYTES:
        return {'label': label, 'error': 'label-too-long'}
    text = ''.join(' ' if character in '\r\n\t' else character for character in label).encode('utf-8')
    surface = surface_new(0, 1, 1)
    context = context_new(surface)
    options = font_options_new()
    font_options_aa(options, 2)  # Grayscale AA; RGB subpixel masks are invalid on transparent strips.
    set_font_options(context, options)
    layout = layout_new(context)
    font = font_new(b'DejaVu Sans Bold')
    try:
        font_size(font, 10 * 1024)
        set_font(layout, font)
        set_paragraph(layout, 1)
        set_text(layout, text, len(text))  # Plain text, never Pango markup.
        ink, logical = Rectangle(), Rectangle()
        extents(layout, C.byref(ink), C.byref(logical))
        left, top = min(0, ink.x), min(0, ink.y)
        width = max(1, logical.width, ink.x + ink.width) - left
        height = max(1, logical.height, ink.y + ink.height) - top
        if width > MAX_WIDTH or height > MAX_HEIGHT:
            return {'label': label, 'error': 'label-raster-limit'}
        scale = min(1, 15 / height)
        final_width, final_height = max(1, math.ceil(width * scale)), max(1, math.ceil(height * scale))
        context_free(context)
        surface_free(surface)
        surface = surface_new(0, final_width, final_height)
        context = context_new(surface)
        set_font_options(context, options)
        scale_context(context, scale, scale)
        set_color(context, 1, 1, 1, 1)
        move_to(context, -left, -top)
        layout_update(context, layout)
        layout_draw(context, layout)
        output = bytearray()
        @Write
        def write(_closure, data, count):
            if len(output) + count > MAX_PNG_BYTES:
                return 11  # CAIRO_STATUS_WRITE_ERROR; no unbounded output allocation.
            output.extend(C.string_at(data, count))
            return 0
        if write_png(surface, write, None) != 0:
            return {'label': label, 'error': 'label-raster-limit'}
        return {'label': label, 'width': final_width, 'height': final_height,
            'png': base64.b64encode(output).decode('ascii')}
    finally:
        font_options_free(options)
        font_free(font)
        unref(layout)
        context_free(context)
        surface_free(surface)


def main():
    raw = sys.stdin.buffer.read(MAX_INPUT + 1)
    if len(raw) > MAX_INPUT:
        raise ValueError('Input limit')
    labels = json.loads(raw)
    if not isinstance(labels, list) or len(labels) > 15:
        raise ValueError('Batch limit')
    print(json.dumps([render(label) for label in labels], ensure_ascii=True, separators=(',', ':')))


if __name__ == '__main__':
    try:
        main()
    except Exception:
        print('Label rendering failed', file=sys.stderr)
        raise SystemExit(1)
