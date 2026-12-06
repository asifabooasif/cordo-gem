"""Gem ERP :: tools/android-icons.py
Makes the Android app's launcher icons, splash picture and notification icon from icons/icon-512.png and
icons/maskable-512.png. Run by the "Build Android app" GitHub workflow (needs Pillow: pip install pillow)."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
src = Image.open(os.path.join(ROOT, 'icons', 'icon-512.png')).convert('RGBA')
mk = Image.open(os.path.join(ROOT, 'icons', 'maskable-512.png')).convert('RGBA')

for d, n in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    out = os.path.join(RES, 'mipmap-' + d)
    os.makedirs(out, exist_ok=True)
    src.resize((n, n), Image.LANCZOS).save(os.path.join(out, 'ic_launcher.png'))
    m = mk.resize((n, n), Image.LANCZOS)
    mask = Image.new('L', (n, n), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, n - 1, n - 1), fill=255)
    r = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    r.paste(m, (0, 0), mask)
    r.save(os.path.join(out, 'ic_launcher_round.png'))

dr = os.path.join(RES, 'drawable')
os.makedirs(dr, exist_ok=True)
src.resize((288, 288), Image.LANCZOS).save(os.path.join(dr, 'splash.png'))
# notification icon: a white silhouette (Android shows small icons in one colour)
n = 96
a = src.resize((n, n), Image.LANCZOS).split()[3].point(lambda v: 255 if v > 140 else 0)
w = Image.new('RGBA', (n, n), (255, 255, 255, 0))
w.putalpha(a)
w.save(os.path.join(dr, 'ic_notification_icon.png'))
print('Android icons made in', RES)
