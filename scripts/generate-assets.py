"""Generates icon / splash / notification assets (optional: the PNGs are already in /assets).
Requires: pip install pillow"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
BOLD = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
REG = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
CYAN, BLUE, VIOLET = (56, 189, 248), (59, 130, 246), (139, 92, 246)

def rr(d, box, r, outline, w):
    d.rounded_rectangle(box, radius=r, outline=outline, width=w)

def glyph(size, color_main, color_alt, glow=True, bg=None):
    """Symmetrical neon emblem: nested rounded frames + bag glyph. Returns RGBA at `size`."""
    S = size * 2
    base = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    layers = []
    def draw_all(d, alpha):
        c, a = color_main, color_alt
        u = S / 100.0
        rr(d, (8*u, 8*u, 92*u, 92*u), 22*u, c + (alpha,), max(2, int(1.6*u)))
        rr(d, (17*u, 17*u, 83*u, 83*u), 16*u, a + (int(alpha*0.8),), max(2, int(1.3*u)))
        # backpack: body, top loop handle, flap line, front pocket, symmetric straps
        rr(d, (32*u, 38*u, 68*u, 76*u), 13*u, c + (alpha,), max(2, int(2.2*u)))
        d.arc((43*u, 29*u, 57*u, 47*u), 180, 360, fill=a + (alpha,), width=max(2, int(2.2*u)))
        d.line((32.5*u, 53*u, 67.5*u, 53*u), fill=a + (alpha,), width=max(2, int(1.8*u)))
        rr(d, (41*u, 60*u, 59*u, 71*u), 4*u, a + (alpha,), max(2, int(1.8*u)))
        for x in (28.5, 71.5):
            d.line((x*u, 46*u, x*u, 66*u), fill=c + (alpha,), width=max(2, int(2.2*u)))
    if glow:
        g = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        draw_all(ImageDraw.Draw(g), 255)
        g = g.filter(ImageFilter.GaussianBlur(S * 0.018))
        base = Image.alpha_composite(base, g)
        base = Image.alpha_composite(base, g)
    sharp = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    draw_all(ImageDraw.Draw(sharp), 255)
    base = Image.alpha_composite(base, sharp)
    return base.resize((size, size), Image.LANCZOS)

def tracked(d, text, font, cx, y, fill, tracking):
    widths = [d.textlength(ch, font=font) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x = cx - total / 2
    for ch, w in zip(text, widths):
        d.text((x, y), ch, font=font, fill=fill)
        x += w + tracking

def splash(path, bg, title_c, credit_c, main, alt, line_c, glow=True):
    W, H = 1200, 1500
    img = Image.new('RGBA', (W, H), bg + (255,))
    g = glyph(560, main, alt, glow=glow)
    img.alpha_composite(g, ((W - 560) // 2, 265))
    d = ImageDraw.Draw(img)
    tracked(d, 'SMART BAG ASSISTANT', ImageFont.truetype(BOLD, 74), W/2, 915, title_c, 7)
    # symmetric divider
    d.line((W/2 - 150, 1045, W/2 + 150, 1045), fill=line_c + (255,), width=3)
    d.ellipse((W/2 - 6, 1039, W/2 + 6, 1051), fill=main + (255,))
    f = ImageFont.truetype(REG, 46)
    tracked(d, 'Developed by', f, W/2, 1105, credit_c, 4)
    tracked(d, 'Fahad Mehmood Dogar', ImageFont.truetype(BOLD, 58), W/2, 1175, title_c, 3)
    img.save(path)

os.makedirs(OUT, exist_ok=True)
# --- app icon (opaque, 1024) ---
ic = Image.new('RGBA', (1024, 1024), (3, 5, 11, 255))
ic.alpha_composite(glyph(1024, CYAN, VIOLET, glow=True))
ic.convert('RGB').save(os.path.join(OUT, 'icon.png'))
# --- splash images (dark / light) ---
splash(os.path.join(OUT, 'splash-dark.png'), (3, 5, 11), (244, 247, 255), (160, 176, 204), CYAN, VIOLET, (70, 90, 130))
splash(os.path.join(OUT, 'splash-light.png'), (243, 246, 251), (11, 18, 32), (62, 75, 99), (2, 132, 199), (99, 102, 241), (160, 176, 205), glow=False)
# --- android adaptive + notification + favicon ---
fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
fg.alpha_composite(glyph(680, CYAN, VIOLET, glow=True), (172, 172))
fg.save(os.path.join(OUT, 'android-icon-foreground.png'))
Image.new('RGBA', (1024, 1024), (3, 5, 11, 255)).save(os.path.join(OUT, 'android-icon-background.png'))
mono = glyph(432, (255, 255, 255), (255, 255, 255), glow=False)
mono.save(os.path.join(OUT, 'android-icon-monochrome.png'))
glyph(96, (255, 255, 255), (255, 255, 255), glow=False).save(os.path.join(OUT, 'notification-icon.png'))
ic.convert('RGB').resize((48, 48), Image.LANCZOS).save(os.path.join(OUT, 'favicon.png'))
print('assets written to', os.path.abspath(OUT))
