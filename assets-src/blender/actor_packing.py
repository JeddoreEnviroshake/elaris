"""Compact the separate vertex streams written by Blender's actor exporter.

Positions, skin indices, textures, skeleton and motion clips keep their bytes.
Only normals need KHR_mesh_quantization. UVs and weights use core glTF formats.
"""
import json
import math
import struct


def _normal(x, y, z):
    length = math.hypot(x, y, z)
    if not .999 < length < 1.001:
        raise ValueError("Expected a unit surface normal")
    return struct.pack('<3bx', *(round(v * 127 / length) for v in (x, y, z)))


def _uv(u, v):
    if not (0 <= u <= 1 and 0 <= v <= 1):
        raise ValueError("Actor UV outside its baked sheet")
    return struct.pack('<2H', round(u * 65535), round(v * 65535))


def _weights(*weights):
    # Distribute rounding error by largest remainder. Keep unused joints at
    # zero and the integer sum exactly 65535 before GPU normalization.
    total = sum(weights)
    if min(weights) < 0 or not .99999 < total < 1.00001:
        raise ValueError("Invalid skin weights")
    exact = [w * 65535 / total for w in weights]
    rounded = [int(w) for w in exact]
    order = sorted(range(4), key=lambda i: rounded[i] - exact[i])
    for i in order[:65535 - sum(rounded)]:
        rounded[i] += 1
    return struct.pack('<4H', *rounded)


def pack_actor(raw):
    magic, version, size, n, tag = struct.unpack_from('<4sIII4s', raw)
    if (magic, version, size, tag) != (b'glTF', 2, len(raw), b'JSON') or raw[24+n:28+n] != b'BIN\0':
        raise ValueError("Expected a Blender binary glTF")
    doc = json.loads(raw[20:20+n])
    data = raw[28+n:]
    if len(doc['buffers']) != 1 or not doc.get('skins'):
        raise ValueError("Expected a single-buffer skinned model")
    views = doc['bufferViews']
    chunks = [data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]
    formats = {'NORMAL': (3, 5120, _normal), 'TEXCOORD_0': (2, 5123, _uv), 'WEIGHTS_0': (4, 5123, _weights)}
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            for key, (width, component, encode) in formats.items():
                attr = doc['accessors'][prim['attributes'][key]]
                index = attr['bufferView']
                view = views[index]
                if (attr['componentType'] != 5126 or attr['type'] != f'VEC{width}'
                        or attr.get('byteOffset', 0) or 'sparse' in attr or 'byteStride' in view
                        or len(chunks[index]) != attr['count'] * width * 4
                        or sum(a.get('bufferView') == index for a in doc['accessors']) != 1):
                    raise ValueError(f"Expected a dedicated float stream for {key}")
                values = struct.iter_unpack(f'<{width}f', chunks[index])
                chunks[index] = b''.join(encode(*v) for v in values)
                attr.update(componentType=component, normalized=True)
                attr.pop('min', None)
                attr.pop('max', None)
                if key == 'NORMAL':
                    view['byteStride'] = 4  # glTF aligns each vertex to four bytes

    binary = bytearray()
    for view, chunk in zip(views, chunks):
        view.update(byteOffset=len(binary), byteLength=len(chunk))
        binary.extend(chunk)
        binary.extend(b'\0' * (-len(chunk) % 4))
    doc['buffers'][0]['byteLength'] = len(binary)
    for key in ('extensionsUsed', 'extensionsRequired'):
        extensions = doc.setdefault(key, [])
        if 'KHR_mesh_quantization' not in extensions:
            extensions.append('KHR_mesh_quantization')
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    return (struct.pack('<4sIII4s', magic, version, 28 + len(text) + len(binary), len(text), tag)
            + text + struct.pack('<I4s', len(binary), b'BIN\0') + binary)
