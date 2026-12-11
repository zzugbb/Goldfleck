"""Bake seamless asphalt granules and bark relief into portable glTF maps."""

import struct
import zlib
from pathlib import Path

import bpy
import numpy as np


SIZE = 512


def noise(rng, columns, rows):
    grid = rng.random((rows, columns))
    x = np.arange(SIZE) * columns / SIZE
    y = np.arange(SIZE) * rows / SIZE
    ix, iy = x.astype(int), y.astype(int)
    fx, fy = x - ix, y - iy
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = grid[iy[:, None], ix[None, :]]
    b = grid[iy[:, None], (ix[None, :] + 1) % columns]
    c = grid[(iy[:, None] + 1) % rows, ix[None, :]]
    d = grid[(iy[:, None] + 1) % rows, (ix[None, :] + 1) % columns]
    return ((a * (1 - sx) + b * sx) * (1 - sy[:, None])
            + (c * (1 - sx) + d * sx) * sy[:, None])


def png(path, data):
    def chunk(tag, body):
        return (struct.pack('>I', len(body)) + tag + body
                + struct.pack('>I', zlib.crc32(tag + body)))
    values = np.clip(data * 255 + .5, 0, 255).astype('uint8')
    rows = b''.join(b'\0' + row.tobytes() for row in values)
    dimensions = struct.pack('>IIBBBBB', SIZE, SIZE, 8, 2, 0, 0, 0)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', dimensions)
                     + chunk(b'IDAT', zlib.compress(rows, level=8)) + chunk(b'IEND', b''))


def maps(folder, name, albedo, relief, intensity):
    variation = (1 - albedo)[..., None]
    tint = np.array([.995, 1, 1.014]) if name == 'Asphalt' else np.array([1.10, .97, .82])
    rgb = albedo[..., None] * tint + variation * .006
    dx = (np.roll(relief, -1, axis=1) - np.roll(relief, 1, axis=1)) * intensity
    dy = (np.roll(relief, -1, axis=0) - np.roll(relief, 1, axis=0)) * intensity
    normals = np.stack((-dx, dy, np.ones_like(dx)), axis=-1)
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    paths = [Path(folder) / f'{name} color.png', Path(folder) / f'{name} normal.png']
    png(paths[0], rgb)
    png(paths[1], normals * .5 + .5)
    base, normal = (bpy.data.images.load(str(path)) for path in paths)
    normal.colorspace_settings.name = 'Non-Color'
    for picture in (base, normal):
        picture.pack()
    return base, normal


def asphalt(folder):
    rng = np.random.default_rng(1901)
    stone = noise(rng, 205, 193)
    fine = noise(rng, 357, 351)
    large = noise(rng, 11, 12) * .65 + noise(rng, 4, 5) * .35
    granules = np.maximum(stone - .56, 0) ** .75
    binder = noise(rng, 103, 96)
    albedo = .252 + (large - .5) * .063 + (binder - .5) * .027 + (fine - .5) * .048 + granules * .17
    return maps(folder, 'Asphalt', albedo, stone * .56 + fine * .17, .73)


def bark(folder):
    rng = np.random.default_rng(2917)
    wide = noise(rng, 27, 5)
    row = np.arange(SIZE)
    drift = np.rint(5 * np.sin(row * np.pi * 2 / SIZE) + 2 * np.sin(row * np.pi * 8 / SIZE)).astype(int)
    ridges = np.array([np.roll(values, shift) for values, shift in zip(wide, drift)])
    narrow = noise(rng, 90, 14)
    dust = noise(rng, 169, 174)
    banks = np.clip(ridges * 1.35 + narrow * .35 - .18, 0, 1)
    lenticels = np.clip(noise(rng, 89, 172) * .9 + dust * .36 - .62, 0, .48)
    albedo = .22 + banks * .139 + dust * .060 + (noise(rng, 7, 16) - .5) * .076 - lenticels * .060
    return maps(folder, 'Bark', albedo, banks * .79 + dust * .13 - lenticels * .23, 1.8)
