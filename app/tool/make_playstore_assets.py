import os
import math
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUTPUT_DIR = "/Users/avneeshkumarmishra/Documents/merepoints/playstore_assets"
os.makedirs(OUTPUT_DIR, exist_ok=True)

LOGO_PATH = "/Users/avneeshkumarmishra/Documents/merepoints/app/assets/brand/logo.png"
ICON_PATH = "/Users/avneeshkumarmishra/Documents/merepoints/app/assets/brand/icon-1024.png"

# Palette
DARK_NAVY = (15, 23, 42)      # #0F172A
FOREST_DARK = (12, 30, 10)    # #0C1E0A
FOREST = (22, 51, 0)          # #163300
FOREST_LIGHT = (46, 85, 20)
GOLD = (244, 170, 4)          # #F4AA04
GOLD_LIGHT = (254, 240, 138)
CREAM = (248, 246, 240)       # #F8F6F0
WHITE = (255, 255, 255)
SOIL = (28, 25, 23)           # #1C1917
MUTED = (120, 113, 108)       # #78716C
LINE = (231, 229, 228)        # #E7E5E4
GREEN_ACC = (34, 197, 94)
BLUE_ACC = (37, 99, 235)

def get_font(size, bold=False):
    font_path = "/System/Library/Fonts/HelveticaNeue.ttc"
    idx = 1 if bold else 0
    try:
        return ImageFont.truetype(font_path, size, index=idx)
    except:
        return ImageFont.load_default()

def draw_rounded_rect(draw, bbox, radius, fill=None, outline=None, width=1):
    draw.rounded_rectangle(bbox, radius=radius, fill=fill, outline=outline, width=width)

def create_gradient_bg(width, height, top_color, bottom_color):
    base = Image.new("RGBA", (width, height), top_color)
    top_r, top_g, top_b = top_color[:3]
    bot_r, bot_g, bot_b = bottom_color[:3]
    for y in range(height):
        factor = y / float(height)
        r = int(top_r + (bot_r - top_r) * factor)
        g = int(top_g + (bot_g - top_g) * factor)
        b = int(top_b + (bot_b - top_b) * factor)
        base.paste((r, g, b, 255), [0, y, width, y + 1])
    return base

# -------------------------------------------------------------
# 1. 512x512 Play Store App Icon
# -------------------------------------------------------------
def generate_icon_512():
    if os.path.exists(ICON_PATH):
        src = Image.open(ICON_PATH).convert("RGBA")
        icon = src.resize((512, 512), Image.Resampling.LANCZOS)
    else:
        icon = Image.new("RGBA", (512, 512), FOREST)
        draw = ImageDraw.Draw(icon)
        draw.text((256, 256), "MP", fill=GOLD, font=get_font(180, bold=True), anchor="mm")
    out_path = os.path.join(OUTPUT_DIR, "1_playstore_icon_512.png")
    icon.save(out_path, "PNG")
    print("Generated 512x512 Icon:", out_path)

# -------------------------------------------------------------
# 2. 1024x500 Feature Graphic
# -------------------------------------------------------------
def generate_feature_graphic():
    w, h = 1024, 500
    img = create_gradient_bg(w, h, (10, 26, 8), (22, 51, 0))
    draw = ImageDraw.Draw(img)

    # Decorative background circles
    for r in [400, 300, 200]:
        draw.ellipse([(850 - r, 250 - r), (850 + r, 250 + r)], outline=(244, 170, 4, 25), width=2)

    # Logo
    if os.path.exists(LOGO_PATH):
        logo = Image.open(LOGO_PATH).convert("RGBA")
        # Resize logo to width ~320
        lw = 320
        lh = int(logo.height * (lw / logo.width))
        logo = logo.resize((lw, lh), Image.Resampling.LANCZOS)
        img.paste(logo, (70, 80), logo)

    # Text
    f_title = get_font(42, bold=True)
    f_sub = get_font(22, bold=False)
    f_pill = get_font(18, bold=True)

    draw.text((70, 220), "Loyalty points on every bill.", fill=WHITE, font=f_title)
    draw.text((70, 280), "For building material shops & their Site Experts.", fill=(220, 220, 220), font=f_sub)
    draw.text((70, 315), "Carpenters · Painters · Plumbers · Electricians · Contractors", fill=GOLD_LIGHT, font=f_sub)

    # Feature badges
    badges = [
        ("⚡ 5-Sec QR Scan", 70),
        ("💰 Cash & UPI Payouts", 270),
        ("🏆 Silver · Gold · Platinum", 510),
    ]
    for text, bx in badges:
        draw_rounded_rect(draw, (bx, 380, bx + 180, 424), 22, fill=(244, 170, 4, 35), outline=(244, 170, 4, 180), width=1)
        draw.text((bx + 90, 402), text, fill=WHITE, font=f_pill, anchor="mm")

    # Right side phone preview card
    pw, ph = 260, 380
    px, py = 720, 70
    draw_rounded_rect(draw, (px, py, px + pw, py + ph), 24, fill=WHITE, outline=GOLD, width=3)
    pdraw = ImageDraw.Draw(img)
    # Card top
    draw_rounded_rect(pdraw, (px, py, px + pw, py + 80), 24, fill=FOREST)
    pdraw.rectangle((px, py + 50, px + pw, py + 80), fill=FOREST)
    pdraw.text((px + 20, py + 30), "Namaste, Ramesh", fill=WHITE, font=get_font(16, bold=True))
    pdraw.text((px + 20, py + 52), "Sharma Hardware pe", fill=(200, 200, 200), font=get_font(12))

    # Points block
    draw_rounded_rect(pdraw, (px + 15, py + 95, px + pw - 15, py + 185), 14, fill=CREAM)
    pdraw.text((px + 30, py + 110), "Points balance", fill=MUTED, font=get_font(12, bold=True))
    pdraw.text((px + 30, py + 132), "2,450 pts", fill=FOREST, font=get_font(28, bold=True))
    pdraw.text((px + 30, py + 165), "= ₹2,450 cash / UPI", fill=(180, 100, 0), font=get_font(12, bold=True))

    # Tier badge
    draw_rounded_rect(pdraw, (px + 15, py + 200, px + pw - 15, py + 260), 12, fill=(244, 170, 4, 20))
    pdraw.text((px + 30, py + 215), "Gold Level (80%)", fill=SOIL, font=get_font(14, bold=True))
    draw_rounded_rect(pdraw, (px + 30, py + 238, px + pw - 30, py + 246), 4, fill=WHITE)
    draw_rounded_rect(pdraw, (px + 30, py + 238, px + 170, py + 246), 4, fill=GOLD)

    # Action button
    draw_rounded_rect(pdraw, (px + 15, py + 280, px + pw - 15, py + 330), 14, fill=GOLD)
    pdraw.text((px + pw//2, py + 305), "Redeem Points", fill=SOIL, font=get_font(15, bold=True), anchor="mm")

    out_path = os.path.join(OUTPUT_DIR, "2_playstore_feature_graphic_1024x500.png")
    img.save(out_path, "PNG")
    print("Generated Feature Graphic:", out_path)

if __name__ == "__main__":
    generate_icon_512()
    generate_feature_graphic()
