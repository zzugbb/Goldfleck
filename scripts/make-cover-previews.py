"""Refresh gallery thumbnails from the works' original covers (requires Pillow)."""

import argparse
from pathlib import Path

from PIL import Image, ImageOps

designs = Path(__file__).resolve().parents[1] / "designs"
covers = {source.parent.name: source for source in sorted(designs.glob("*/cover.jpg"))}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--work", choices=covers, help="Generate only this work's preview")
selected = parser.parse_args().work
for source in ([covers[selected]] if selected else covers.values()):
    with Image.open(source) as image:
        preview = ImageOps.exif_transpose(image).convert("RGB")
        preview.thumbnail((864, 864), Image.Resampling.LANCZOS)
        preview.save(source.with_name("cover-small.webp"), quality=84, method=6)
