import sys, zlib, struct, glob, os
# Strips the alpha channel from iOS AppIcon PNGs (App Store rejects alpha).
# Usage: python3 tools/flatten-ios-icons.py [png ...]
# With no arguments it processes src-tauri/gen/apple/Assets.xcassets/AppIcon.appiconset/*.png

def decode(path):
    d = open(path, 'rb').read()
    pos = 8; idat = b''; w = h = None
    while pos < len(d):
        ln = struct.unpack('>I', d[pos:pos+4])[0]; typ = d[pos+4:pos+8]; data = d[pos+8:pos+8+ln]
        if typ == b'IHDR':
            w, h, bd, ct, cm, fm, im = struct.unpack('>IIBBBBB', data)
            assert bd == 8 and ct == 6 and im == 0, (bd, ct, im)
        elif typ == b'IDAT': idat += data
        pos += 12 + ln
    raw = zlib.decompress(idat); bpp = 4; stride = w * bpp
    out = bytearray(); prev = bytearray(stride)
    p = 0
    for y in range(h):
        f = raw[p]; p += 1
        line = bytearray(raw[p:p+stride]); p += stride
        if f == 1:
            for i in range(bpp, stride): line[i] = (line[i] + line[i-bpp]) & 255
        elif f == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride):
                a = line[i-bpp] if i >= bpp else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(stride):
                a = line[i-bpp] if i >= bpp else 0; b = prev[i]; c = prev[i-bpp] if i >= bpp else 0
                pa = abs(b - c); pb = abs(a - c); pc = abs(a + b - 2*c)
                pr = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        out += line; prev = line
    return w, h, bytes(out)

def chunk(t, data):
    return struct.pack('>I', len(data)) + t + data + struct.pack('>I', zlib.crc32(t + data) & 0xffffffff)

def write_rgb(path, w, h, rgba):
    rows = bytearray()
    for y in range(h):
        rows.append(0)
        base = y * w * 4
        for x in range(w):
            i = base + x * 4
            rows += rgba[i:i+3]
    out = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(bytes(rows), 9)) + chunk(b'IEND', b'')
    open(path, 'wb').write(out)

for path in sys.argv[1:]:
    w, h, rgba = decode(path)
    alpha_min = min(rgba[3::4])
    assert alpha_min == 255, (path, alpha_min)
    write_rgb(path, w, h, rgba)
    print('flattened', path.split('/')[-1], w, h)
