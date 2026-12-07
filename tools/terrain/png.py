"""Minimal deterministic PNG writer/reader (standard library only): 16-bit greyscale and 8-bit RGBA."""
import struct
import zlib


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)


def write_png(path, width: int, height: int, rows: list, bit_depth: int, colour_type: int) -> bytes:
    """rows: one bytes object per row (already packed, big-endian for 16 bit). Filter 0 (none) on every row.
    path None: only encode (the bytes are returned either way)."""
    raw = b''.join(b'\x00' + r for r in rows)
    head = struct.pack('>IIBBBBB', width, height, bit_depth, colour_type, 0, 0, 0)
    data = b'\x89PNG\r\n\x1a\n' + _chunk(b'IHDR', head) + _chunk(b'IDAT', zlib.compress(raw, 9)) + _chunk(b'IEND', b'')
    if path:
        with open(path, 'wb') as f:
            f.write(data)
    return data


def write_gray16(path, width: int, height: int, values: list) -> bytes:
    """values: width*height ints 0..65535, row-major (row = z index)."""
    rows = [struct.pack('>%dH' % width, *values[j * width:(j + 1) * width]) for j in range(height)]
    return write_png(path, width, height, rows, 16, 0)


def write_rgba8(path, width: int, height: int, channels: list) -> bytes:
    """channels: four lists of width*height ints 0..255."""
    r, g, b, a = channels
    rows = []
    for j in range(height):
        o = j * width
        row = bytearray(width * 4)
        row[0::4] = bytes(r[o:o + width])
        row[1::4] = bytes(g[o:o + width])
        row[2::4] = bytes(b[o:o + width])
        row[3::4] = bytes(a[o:o + width])
        rows.append(bytes(row))
    return write_png(path, width, height, rows, 8, 6)


def read_gray16(path: str):
    """(width, height, values) of a filter-0 16-bit greyscale PNG written by write_gray16."""
    data = open(path, 'rb').read()
    pos, idat, w, h = 8, b'', 0, 0
    while pos < len(data):
        n, kind = struct.unpack('>I4s', data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + n]
        if kind == b'IHDR':
            w, h = struct.unpack('>II', body[:8])
        elif kind == b'IDAT':
            idat += body
        pos += 12 + n
    raw = zlib.decompress(idat)
    stride = 1 + 2 * w
    out = []
    for j in range(h):
        out.extend(struct.unpack('>%dH' % w, raw[j * stride + 1:(j + 1) * stride]))
    return w, h, out
