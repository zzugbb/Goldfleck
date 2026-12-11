"""Draw the replaceable building and doorway sign faces."""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def fascia(folder, font, label):
    artwork = Image.new('RGB', (512, 512), '#26453d')
    draw = ImageDraw.Draw(artwork)
    draw.rectangle((35, 37, 115, 45), fill='#b9b283')
    draw.text((34, 225), label, font=ImageFont.truetype(font, 205), anchor='lm', fill='#f3eee1')
    draw.text((40, 378), '数据中心', font=ImageFont.truetype(font, 53), anchor='lm', fill='#f3eee1')
    draw.text((41, 452), 'DATA CENTER', font=ImageFont.truetype(font, 34), anchor='lm', fill='#d6dfd1')
    artwork.save(folder / 'building.png', optimize=True)


def entry(folder, font, name, text, translation, colour):
    artwork = Image.new('RGB', (512, 192), colour)
    draw = ImageDraw.Draw(artwork)
    draw.rectangle((14, 20, 21, 171), fill='#c0b076')
    draw.text((47, 62), text, font=ImageFont.truetype(font, 67), anchor='lm', fill='#f4efe1')
    draw.text((49, 141), translation, font=ImageFont.truetype(font, 38), anchor='lm', fill='#e2decb')
    artwork.save(folder / f'{name}.png', optimize=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--font', required=True)
    cli.add_argument('--out', required=True, type=Path)
    cli.add_argument('--label', default='B')
    config = cli.parse_args()
    config.out.mkdir(parents=True, exist_ok=True)
    fascia(config.out, config.font, config.label)
    entry(config.out, config.font, 'walk', '人行入口', 'PEDESTRIAN', '#26453d')
    entry(config.out, config.font, 'service', '设备入口', 'EQUIPMENT', '#545043')
