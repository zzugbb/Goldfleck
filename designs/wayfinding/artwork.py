"""Render the editable sign copy as opaque sRGB face textures."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def font(path, size, weight):
    face = ImageFont.truetype(str(path), size)
    try:
        face.set_variation_by_axes([weight])
    except OSError:
        pass
    return face


def fitted(draw, path, text, at, size, weight, width, ink, anchor='lm'):
    face = font(path, size, weight)
    while draw.textlength(text, font=face) > width and size > 12:
        size -= 2
        face = font(path, size, weight)
    draw.text(at, text, font=face, fill=ink, anchor=anchor)


def arrow(draw, cx, cy, direction, span, ink):
    # Points are drawn as a single silhouette, then rotated around the face centre.
    points = [(-.45, -.080), (.13, -.080), (-.06, -.270), (.055, -.385),
              (.45, 0), (.055, .385), (-.06, .270), (.13, .080), (-.45, .080)]
    orientations = {
        'right': lambda x, y: (x, y), 'up': lambda x, y: (y, -x),
        'left': lambda x, y: (-x, -y), 'down': lambda x, y: (-y, x),
    }
    draw.polygon([(cx + x * span, cy + y * span) for x, y in (orientations[direction](*point) for point in points)], ink)


def pictogram(draw, kind, cx, cy, color):
    if kind == 'person':
        draw.ellipse((cx - 13, cy - 55, cx + 13, cy - 29), fill=color)
        draw.line([(cx - 2, cy - 18), (cx - 13, cy + 11), (cx + 9, cy + 27), (cx + 19, cy + 51)], width=10, fill=color, joint='curve')
        draw.line([(cx - 13, cy + 9), (cx - 24, cy + 35), (cx - 39, cy + 51)], width=10, fill=color, joint='curve')
        draw.line([(cx - 1, cy - 19), (cx + 23, cy + 3), (cx + 39, cy + 2)], width=9, fill=color, joint='curve')
        draw.line([(cx - 4, cy - 15), (cx - 28, cy - 2), (cx - 38, cy + 14)], width=9, fill=color, joint='curve')
    else:
        a, b, c = (cx, cy - 49), (cx - 42, cy - 29), (cx + 41, cy - 29)
        d, e, f = (cx, cy - 9), (cx - 42, cy + 23), (cx + 41, cy + 23)
        g = (cx, cy + 44)
        for points in ([a, b, d, c, a], [b, e, g, f, c], [d, g], [(cx - 20, cy - 39), (cx + 22, cy - 19)]):
            draw.line(points, fill=color, width=7, joint='curve')


def building_face(copy, path):
    im = Image.new('RGB', (768, 648), copy['background'])
    draw = ImageDraw.Draw(im)
    draw.rectangle((46, 48, 112, 57), fill='#9acbba')
    fitted(draw, path, copy['number'], (45, 266), 365, 690, 665, copy['ink'])
    fitted(draw, path, copy['label'], (49, 490), 65, 650, 665, copy['ink'])
    fitted(draw, path, copy['english'], (52, 567), 35, 580, 658, '#c7ded8')
    return im


def direction_face(copy, path):
    im = Image.new('RGB', (1280, 269), copy['background'])
    draw = ImageDraw.Draw(im)
    draw.rectangle((0, 0, 15, 269), fill=copy['band'])
    fitted(draw, path, copy['label'], (69, 108), 109, 690, 920, copy['ink'])
    fitted(draw, path, copy['english'], (75, 207), 38, 600, 904, '#d0e2dc')
    arrow(draw, 1100, 135, copy['arrow'], 148, copy['ink'])
    return im


def door_face(copy, path):
    im = Image.new('RGB', (920, 320), copy['background'])
    draw = ImageDraw.Draw(im)
    draw.rectangle((0, 0, 13, 320), fill=copy['band'])
    # This block visually pairs the wall signs with the corresponding side of the junction sign.
    pictogram(draw, copy['icon'], 112, 155, copy['band'])
    draw.rectangle((197, 68, 201, 251), fill=copy['band'])
    fitted(draw, path, copy['label'], (244, 126), 96, 690, 621, copy['ink'])
    fitted(draw, path, copy['english'], (248, 225), 41, 600, 618, copy['ink'])
    return im


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--font', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--signs', type=Path, default=Path(__file__).with_name('signs.json'))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    signs = json.loads(args.signs.read_text(encoding='utf-8'))
    building_face(signs['building']['face'], args.font).save(args.out / 'building.png', optimize=True)
    for row, copy in enumerate(signs['junction']['faces']):
        direction_face(copy, args.font).save(args.out / f'junction-{row}.png', optimize=True)
    for id_ in ('walk', 'service'):
        door_face(signs[id_]['face'], args.font).save(args.out / f'{id_}.png', optimize=True)


if __name__ == '__main__':
    main()
