"""Generate the default letter mask once, using Noto Sans SC and Pillow."""
from pathlib import Path
import sys, zlib
from PIL import Image, ImageDraw, ImageFont

font = ImageFont.truetype(sys.argv[1], 192)
font.set_variation_by_axes([760])
mask = Image.new("L", (1024, 256))
ImageDraw.Draw(mask).text((512, 120), "云栖科技园", fill=255, font=font, anchor="mm")
Path(__file__).with_name("name.bin").write_bytes(zlib.compress(mask.tobytes(), 9))
