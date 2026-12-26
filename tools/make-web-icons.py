"""把新站截图生成的 icon-source.png 缩成网页主屏幕图标（输出到 web/，不改源图）。
用法：python tools/make-web-icons.py
依赖：Pillow；原图由 node tools/make-icon.mjs 生成。
"""
from pathlib import Path
from PIL import Image
import sys

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "brand" / "icon-source.png"
OUT = ROOT / "web"
if not SOURCE.exists():
    sys.exit(f"缺少 {SOURCE}，请先运行 node tools/make-icon.mjs")
with Image.open(SOURCE) as image:
    rgba = image.convert("RGBA")
    for size, name in ((180, "apple-touch-icon.png"), (512, "icon-512.png")):
        resized = rgba.resize((size, size), Image.Resampling.LANCZOS)
        target = OUT / name
        resized.save(target, format="PNG", optimize=True)
        print(f"{name}: {size}x{size} {target.stat().st_size} bytes")
