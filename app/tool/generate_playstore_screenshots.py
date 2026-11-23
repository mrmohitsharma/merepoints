import os
from PIL import Image, ImageDraw, ImageFont

OUTPUT_DIR = "/Users/avneeshkumarmishra/Documents/merepoints/playstore_assets"
os.makedirs(OUTPUT_DIR, exist_ok=True)
LOGO_PATH = "/Users/avneeshkumarmishra/Documents/merepoints/app/assets/brand/logo.png"

# Palette
DARK_BG = (15, 23, 42)        # #0F172A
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

def draw_phone_frame(draw, px, py, pw, ph):
    # Shadow
    for i in range(14, 0, -2):
        draw_rounded_rect(draw, (px - i, py - i, px + pw + i, py + ph + i), 60 + i, fill=(0, 0, 0, 15))
    # Bezel
    draw_rounded_rect(draw, (px, py, px + pw, py + ph), 56, fill=WHITE, outline=(40, 40, 40), width=4)
    # Camera pinhole
    draw.ellipse([(px + pw // 2 - 12, py + 22), (px + pw // 2 + 12, py + 46)], fill=(20, 20, 20))
    # Status bar
    f_stat = get_font(20, bold=True)
    draw.text((px + 50, py + 25), "10:30", fill=(30, 30, 30), font=f_stat)
    draw.text((px + pw - 130, py + 25), "5G  100%", fill=(30, 30, 30), font=f_stat)

def draw_top_marketing(draw, category, headline, subtitle, theme="green"):
    pill_fill = (244, 170, 4, 40) if theme == "green" else (37, 99, 235, 40)
    pill_border = GOLD if theme == "green" else BLUE_ACC
    draw_rounded_rect(draw, (80, 110, 440, 165), 26, fill=pill_fill, outline=pill_border, width=2)
    draw.text((260, 137), category, fill=GOLD if theme == "green" else BLUE_ACC, font=get_font(22, bold=True), anchor="mm")
    draw.text((80, 195), headline, fill=WHITE, font=get_font(60, bold=True))
    draw.text((80, 275), subtitle, fill=(210, 215, 225), font=get_font(28, bold=False))

# Vector Icon Helpers
def draw_check(draw, x, y, size=24, color=GREEN_ACC, width=3):
    draw.line((x, y + size * 0.5, x + size * 0.35, y + size * 0.85), fill=color, width=width)
    draw.line((x + size * 0.35, y + size * 0.85, x + size, y + size * 0.15), fill=color, width=width)

def draw_camera_icon(draw, cx, cy, size=32, color=GOLD):
    x0, y0 = cx - size//2, cy - size//2
    draw_rounded_rect(draw, (x0, y0 + 6, x0 + size, y0 + size), 6, fill=None, outline=color, width=3)
    draw_rounded_rect(draw, (x0 + 8, y0, x0 + size - 8, y0 + 6), 3, fill=color)
    draw.ellipse([(cx - 8, cy + 2 - 8), (cx + 8, cy + 2 + 8)], fill=None, outline=color, width=3)

def draw_flash_bolt(draw, cx, cy, size=24, color=GOLD):
    points = [
        (cx + 2, cy - size//2),
        (cx - size//3, cy),
        (cx, cy),
        (cx - 2, cy + size//2),
        (cx + size//3, cy),
        (cx, cy),
    ]
    draw.polygon(points, fill=color)

# ------------------------------------------------------------------------------
# SCREEN 1: Customer Home & Wallet
# ------------------------------------------------------------------------------
def make_screen_1():
    w, h = 1080, 2400
    img = create_gradient_bg(w, h, (10, 25, 8), (22, 51, 0))
    draw = ImageDraw.Draw(img)
    draw_top_marketing(draw, "MERE POINTS WALLET", "Points on Every Bill", "Turn shop purchases into real cash, UPI & gifts", "green")
    
    px, py, pw, ph = 80, 390, 920, 1930
    draw_phone_frame(draw, px, py, pw, ph)

    cy = py + 75
    draw.text((px + 50, cy + 20), "Mere Points", fill=FOREST, font=get_font(34, bold=True))
    draw_rounded_rect(draw, (px + pw - 160, cy + 15, px + pw - 50, cy + 55), 20, fill=CREAM, outline=LINE)
    draw.text((px + pw - 105, cy + 35), "EN | HI", fill=SOIL, font=get_font(18, bold=True), anchor="mm")

    cy += 85
    draw.text((px + 50, cy), "Namaste,", fill=MUTED, font=get_font(24))
    draw.text((px + 50, cy + 32), "Ramesh Kumar", fill=SOIL, font=get_font(38, bold=True))
    draw.text((px + 50, cy + 80), "Carpenter  ·  Gurugram", fill=FOREST_LIGHT, font=get_font(22, bold=True))

    cy += 130
    c_card = (px + 50, cy, px + pw - 50, cy + 360)
    draw_rounded_rect(draw, c_card, 32, fill=FOREST)
    draw.text((px + 90, cy + 35), "TOTAL POINTS BALANCE", fill=(180, 220, 180), font=get_font(20, bold=True))
    draw.text((px + 90, cy + 70), "2,450 pts", fill=GOLD, font=get_font(72, bold=True))
    draw.text((px + 90, cy + 165), "= ₹2,450.00  ·  Cash, UPI or Gift", fill=WHITE, font=get_font(24, bold=True))

    # Action buttons inside card
    btn1 = (px + 90, cy + 230, px + 440, cy + 310)
    draw_rounded_rect(draw, btn1, 24, fill=GOLD)
    draw.text(((btn1[0] + btn1[2]) // 2, (btn1[1] + btn1[3]) // 2), "My QR Code", fill=SOIL, font=get_font(26, bold=True), anchor="mm")

    btn2 = (px + 470, cy + 230, px + pw - 90, cy + 310)
    draw_rounded_rect(draw, btn2, 24, fill=(255, 255, 255, 30), outline=WHITE, width=2)
    draw.text(((btn2[0] + btn2[2]) // 2, (btn2[1] + btn2[3]) // 2), "Redeem Points", fill=WHITE, font=get_font(26, bold=True), anchor="mm")

    # Shop Cards Section
    cy += 400
    draw.text((px + 50, cy), "My Shop Cards (2)", fill=SOIL, font=get_font(30, bold=True))

    # Shop 1
    cy += 50
    s1 = (px + 50, cy, px + pw - 50, cy + 240)
    draw_rounded_rect(draw, s1, 28, fill=CREAM, outline=LINE, width=2)
    draw.text((px + 90, cy + 25), "Sharma Hardware & Ply", fill=SOIL, font=get_font(28, bold=True))
    draw.text((px + 90, cy + 62), "Plywood & Hardware  ·  5% earn rate", fill=MUTED, font=get_font(20))
    draw.text((px + 90, cy + 110), "1,850 pts", fill=FOREST, font=get_font(42, bold=True))
    draw.text((px + 300, cy + 125), "= ₹1,850", fill=GOLD, font=get_font(24, bold=True))
    draw_rounded_rect(draw, (px + 90, cy + 180, px + pw - 90, cy + 200), 10, fill=WHITE)
    draw_rounded_rect(draw, (px + 90, cy + 180, px + 700, cy + 200), 10, fill=GOLD)
    draw.text((px + 90, cy + 208), "Silver Tier (80% towards Gold Tier)", fill=SOIL, font=get_font(18, bold=True))

    # Shop 2
    cy += 265
    s2 = (px + 50, cy, px + pw - 50, cy + 200)
    draw_rounded_rect(draw, s2, 28, fill=CREAM, outline=LINE, width=2)
    draw.text((px + 90, cy + 25), "Gupta Laminates & Adhesives", fill=SOIL, font=get_font(28, bold=True))
    draw.text((px + 90, cy + 62), "Laminates & Adhesives  ·  4% earn rate", fill=MUTED, font=get_font(20))
    draw.text((px + 90, cy + 110), "600 pts", fill=FOREST, font=get_font(42, bold=True))
    draw.text((px + 260, cy + 125), "= ₹600", fill=GOLD, font=get_font(24, bold=True))

    # Recent Transactions Card
    cy += 230
    draw.text((px + 50, cy), "Recent Points Earned", fill=SOIL, font=get_font(30, bold=True))
    cy += 50
    t_box = (px + 50, cy, px + pw - 50, cy + 160)
    draw_rounded_rect(draw, t_box, 24, fill=WHITE, outline=LINE, width=2)
    draw.text((px + 90, cy + 30), "Sharma Hardware & Ply", fill=SOIL, font=get_font(24, bold=True))
    draw.text((px + 90, cy + 65), "Bill amount ₹12,000  ·  INV-8841", fill=MUTED, font=get_font(20))
    draw.text((px + 90, cy + 105), "Today, 10:15 AM", fill=MUTED, font=get_font(18))
    draw.text((px + pw - 90, cy + 45), "+600 pts", fill=FOREST, font=get_font(36, bold=True), anchor="rm")
    draw.text((px + pw - 90, cy + 90), "+ ₹600.00", fill=GOLD, font=get_font(20, bold=True), anchor="rm")

    # Bottom Nav
    ny = py + ph - 110
    draw.rectangle((px, ny, px + pw, py + ph), fill=WHITE)
    draw.line((px, ny, px + pw, ny), fill=LINE, width=2)
    tabs = ["Home", "Explore", "Bills", "Profile"]
    for i, t in enumerate(tabs):
        tx = px + 115 + i * 230
        draw.text((tx, ny + 55), t, fill=FOREST if i == 0 else MUTED, font=get_font(24, bold=(i == 0)), anchor="mm")

    out = os.path.join(OUTPUT_DIR, "screen_1_customer_home.png")
    img.save(out, "PNG")
    print("Saved:", out)

# ------------------------------------------------------------------------------
# SCREEN 2: Counter Scanner
# ------------------------------------------------------------------------------
def make_screen_2():
    w, h = 1080, 2400
    img = create_gradient_bg(w, h, (15, 23, 42), (30, 41, 59))
    draw = ImageDraw.Draw(img)
    draw_top_marketing(draw, "5-SECOND COUNTER CHECKOUT", "Instant Customer QR Scan", "Fast QR camera scanner with zero lag", "blue")
    
    px, py, pw, ph = 80, 390, 920, 1930
    draw_phone_frame(draw, px, py, pw, ph)

    sy = py + 70
    draw_rounded_rect(draw, (px + 4, sy, px + pw - 4, py + ph - 4), 52, fill=(18, 18, 18))

    # Top app bar
    draw.text((px + 60, sy + 40), "<  Scan customer QR to add points", fill=WHITE, font=get_font(28, bold=True))
    draw_rounded_rect(draw, (px + pw - 120, sy + 30, px + pw - 60, sy + 80), 25, fill=(40, 40, 40))
    draw_flash_bolt(draw, px + pw - 90, sy + 55, size=24, color=GOLD)

    # Viewfinder target
    vx, vy, vw, vh = px + 180, sy + 180, 560, 560
    c_len = 80
    b_thick = 10
    draw.line((vx, vy, vx + c_len, vy), fill=GOLD, width=b_thick)
    draw.line((vx, vy, vx, vy + c_len), fill=GOLD, width=b_thick)
    draw.line((vx + vw, vy, vx + vw - c_len, vy), fill=GOLD, width=b_thick)
    draw.line((vx + vw, vy, vx + vw, vy + c_len), fill=GOLD, width=b_thick)
    draw.line((vx, vy + vh, vx + c_len, vy + vh), fill=GOLD, width=b_thick)
    draw.line((vx, vy + vh, vx, vy + vh - c_len), fill=GOLD, width=b_thick)
    draw.line((vx + vw, vy + vh, vx + vw - c_len, vy + vh), fill=GOLD, width=b_thick)
    draw.line((vx + vw, vy + vh, vx + vw, vy + vh - c_len), fill=GOLD, width=b_thick)

    # Laser line
    draw.line((vx + 20, vy + vh//2, vx + vw - 20, vy + vh//2), fill=GOLD, width=4)
    draw_camera_icon(draw, vx + vw//2, vy + vh//2 - 60, size=52, color=GOLD)
    draw.text((vx + vw//2, vy + vh//2 + 50), "Align customer QR code inside frame", fill=(210, 210, 210), font=get_font(22), anchor="mm")
    draw.text((px + pw//2, sy + 790), "Ask customer to open Mere Points > My QR", fill=(180, 180, 180), font=get_font(24), anchor="mm")

    # Lower white sheet
    by = sy + 860
    draw_rounded_rect(draw, (px + 4, by, px + pw - 4, py + ph - 4), 48, fill=WHITE)
    draw.text((px + 50, by + 50), "Or search by mobile number", fill=SOIL, font=get_font(30, bold=True))

    inp = (px + 50, by + 105, px + pw - 50, by + 195)
    draw_rounded_rect(draw, inp, 20, fill=WHITE, outline=LINE, width=2)
    draw.text((px + 80, by + 150), "+91  98100 88214", fill=SOIL, font=get_font(30, bold=True), anchor="lm")
    draw.text((px + pw - 90, by + 150), "Search", fill=FOREST, font=get_font(22, bold=True), anchor="rm")

    btn = (px + 50, by + 225, px + pw - 50, by + 325)
    draw_rounded_rect(draw, btn, 24, fill=WHITE, outline=FOREST, width=3)
    draw.text(((btn[0] + btn[2]) // 2, (btn[1] + btn[3]) // 2), "+  New customer? Add by mobile", fill=FOREST, font=get_font(28, bold=True), anchor="mm")
    draw.text((px + pw//2, by + 360), "They get an SMS with their points and app download link", fill=MUTED, font=get_font(20), anchor="mm")

    # Recent scanned customers list
    draw.text((px + 50, by + 420), "Recent Customers Scanned", fill=SOIL, font=get_font(26, bold=True))
    recents = [
        ("Ramesh Kumar (Carpenter)", "+600 pts", "10:15 AM · Bill ₹12,000"),
        ("Suresh Yadav (Painter)", "+350 pts", "09:42 AM · Bill ₹7,000"),
        ("Mohd. Salim (Contractor)", "+1,200 pts", "Yesterday · Bill ₹24,000"),
    ]
    ry = by + 470
    for name, pts, meta in recents:
        draw_rounded_rect(draw, (px + 50, ry, px + pw - 50, ry + 105), 18, fill=CREAM, outline=LINE)
        draw.text((px + 75, ry + 22), name, fill=SOIL, font=get_font(22, bold=True))
        draw.text((px + 75, ry + 58), meta, fill=MUTED, font=get_font(18))
        draw.text((px + pw - 75, ry + 40), pts, fill=FOREST, font=get_font(28, bold=True), anchor="rm")
        ry += 125

    out = os.path.join(OUTPUT_DIR, "screen_2_scanner.png")
    img.save(out, "PNG")
    print("Saved:", out)

# ------------------------------------------------------------------------------
# SCREEN 3: Counter Add Points
# ------------------------------------------------------------------------------
def make_screen_3():
    w, h = 1080, 2400
    img = create_gradient_bg(w, h, (10, 26, 8), (22, 51, 0))
    draw = ImageDraw.Draw(img)
    draw_top_marketing(draw, "COUNTER ADD POINTS", "Automatic Reward Calculation", "Enter bill amount & send instant points SMS", "green")
    
    px, py, pw, ph = 80, 390, 920, 1930
    draw_phone_frame(draw, px, py, pw, ph)

    cy = py + 75
    draw.text((px + 50, cy + 20), "<  Add points to customer", fill=SOIL, font=get_font(30, bold=True))

    cy += 85
    c_card = (px + 50, cy, px + pw - 50, cy + 130)
    draw_rounded_rect(draw, c_card, 24, fill=CREAM, outline=LINE, width=2)
    draw.ellipse([(px + 80, cy + 20), (px + 155, cy + 95)], fill=FOREST)
    draw.text((px + 117, cy + 57), "RK", fill=WHITE, font=get_font(30, bold=True), anchor="mm")
    draw.text((px + 180, cy + 30), "Ramesh Kumar (Carpenter)", fill=SOIL, font=get_font(28, bold=True))
    draw.text((px + 180, cy + 70), "Silver Tier  ·  Regular Buyer (12 visits)", fill=FOREST_LIGHT, font=get_font(22))

    cy += 165
    draw.text((px + 50, cy), "BILL AMOUNT (₹)", fill=MUTED, font=get_font(22, bold=True))
    cy += 35
    inp_bill = (px + 50, cy, px + pw - 50, cy + 120)
    draw_rounded_rect(draw, inp_bill, 24, fill=WHITE, outline=FOREST, width=3)
    draw.text((px + 90, cy + 60), "₹ 12,000", fill=SOIL, font=get_font(50, bold=True), anchor="lm")

    # Quick Presets
    cy += 140
    draw.text((px + 50, cy), "QUICK PRESETS", fill=MUTED, font=get_font(20, bold=True))
    cy += 30
    presets = ["+ ₹2,500", "+ ₹5,000", "+ ₹10,000", "+ ₹20,000"]
    for i, p in enumerate(presets):
        bx = px + 50 + i * 210
        draw_rounded_rect(draw, (bx, cy, bx + 190, cy + 60), 16, fill=CREAM, outline=LINE)
        draw.text((bx + 95, cy + 30), p, fill=SOIL, font=get_font(20, bold=True), anchor="mm")

    cy += 90
    draw.text((px + 50, cy), "INVOICE / BILL NUMBER", fill=MUTED, font=get_font(22, bold=True))
    cy += 35
    inp_inv = (px + 50, cy, px + pw - 50, cy + 95)
    draw_rounded_rect(draw, inp_inv, 20, fill=WHITE, outline=LINE, width=2)
    draw.text((px + 90, cy + 47), "INV-2026-8841", fill=SOIL, font=get_font(26), anchor="lm")

    # Photo Attachment
    cy += 125
    draw_rounded_rect(draw, (px + 50, cy, px + pw - 50, cy + 95), 20, fill=CREAM, outline=LINE, width=2)
    draw.text((px + 90, cy + 47), "Bill photo attached (receipt_01.jpg)", fill=FOREST, font=get_font(24, bold=True), anchor="lm")
    draw_check(draw, px + pw - 90, cy + 32, size=24, color=GREEN_ACC)

    # Calculation Summary Card
    cy += 130
    sum_card = (px + 50, cy, px + pw - 50, cy + 220)
    draw_rounded_rect(draw, sum_card, 28, fill=FOREST)
    draw.text((px + 90, cy + 35), "LOYALTY REWARD (5% RATE)", fill=(180, 220, 180), font=get_font(22, bold=True))
    draw.text((px + 90, cy + 80), "+ 600 Points", fill=GOLD, font=get_font(60, bold=True))
    draw.text((px + 90, cy + 165), "= ₹600.00 value earned on this bill", fill=WHITE, font=get_font(24))

    # Add Points CTA
    cy += 250
    cta = (px + 50, cy, px + pw - 50, cy + 115)
    draw_rounded_rect(draw, cta, 26, fill=GOLD)
    draw.text(((cta[0] + cta[2]) // 2, (cta[1] + cta[3]) // 2), "Confirm & Add 600 Points", fill=SOIL, font=get_font(32, bold=True), anchor="mm")

    # Toast Success
    cy += 150
    toast = (px + 50, cy, px + pw - 50, cy + 90)
    draw_rounded_rect(draw, toast, 22, fill=(240, 253, 244), outline=GREEN_ACC, width=2)
    draw_check(draw, px + 80, cy + 30, size=24, color=GREEN_ACC)
    draw.text((px + 125, cy + 45), "Points added successfully! SMS sent to customer.", fill=(22, 101, 52), font=get_font(22, bold=True), anchor="lm")

    out = os.path.join(OUTPUT_DIR, "screen_3_counter.png")
    img.save(out, "PNG")
    print("Saved:", out)

# ------------------------------------------------------------------------------
# SCREEN 4: Loyalty Goals & Tiers
# ------------------------------------------------------------------------------
def make_screen_4():
    w, h = 1080, 2400
    img = create_gradient_bg(w, h, (10, 25, 8), (22, 51, 0))
    draw = ImageDraw.Draw(img)
    draw_top_marketing(draw, "CUSTOMER RETENTION", "Silver · Gold · Platinum Tiers", "Boost repeat sales with loyalty goals & perks", "green")
    
    px, py, pw, ph = 80, 390, 920, 1930
    draw_phone_frame(draw, px, py, pw, ph)

    cy = py + 75
    draw.text((px + 50, cy + 20), "<  Extra rewards near you", fill=SOIL, font=get_font(30, bold=True))
    draw.text((px + 50, cy + 65), "Sharma Hardware & Ply — Loyalty Perks", fill=MUTED, font=get_font(22))

    # Tier Progress Card
    cy += 120
    t_card = (px + 50, cy, px + pw - 50, cy + 300)
    draw_rounded_rect(draw, t_card, 28, fill=FOREST)
    draw.text((px + 90, cy + 35), "YOUR SHOP LEVEL", fill=(180, 220, 180), font=get_font(20, bold=True))
    draw.text((px + 90, cy + 75), "Gold Level (80% Completed)", fill=GOLD, font=get_font(38, bold=True))
    draw.text((px + 90, cy + 130), "Spend ₹3,000 more this year to unlock Gold Tier (6% points on every bill!)", fill=WHITE, font=get_font(22))
    # Bar
    draw_rounded_rect(draw, (px + 90, cy + 205, px + pw - 90, cy + 225), 10, fill=(255, 255, 255, 40))
    draw_rounded_rect(draw, (px + 90, cy + 205, px + 720, cy + 225), 10, fill=GOLD)
    draw.text((px + 90, cy + 250), "Silver (5%)", fill=GOLD, font=get_font(20, bold=True))
    draw.text((px + 450, cy + 250), "Gold (6%)", fill=WHITE, font=get_font(20, bold=True), anchor="mm")
    draw.text((px + pw - 90, cy + 250), "Platinum (8%)", fill=(180, 220, 180), font=get_font(20, bold=True), anchor="rm")

    # Goals Section
    cy += 335
    draw.text((px + 50, cy), "Active Loyalty Goals", fill=SOIL, font=get_font(30, bold=True))

    # Goal 1: Visits
    cy += 50
    g1 = (px + 50, cy, px + pw - 50, cy + 235)
    draw_rounded_rect(draw, g1, 24, fill=CREAM, outline=LINE, width=2)
    draw.text((px + 90, cy + 28), "Goal: 5 Visits in 30 Days", fill=SOIL, font=get_font(28, bold=True))
    draw.text((px + 90, cy + 65), "Visit shop 5 times & get 500 bonus points", fill=MUTED, font=get_font(20))
    draw_rounded_rect(draw, (px + 90, cy + 110, px + pw - 90, cy + 135), 12, fill=WHITE)
    draw_rounded_rect(draw, (px + 90, cy + 110, px + 700, cy + 135), 12, fill=FOREST)
    draw.text((px + 90, cy + 155), "4 of 5 visits done (80%)", fill=FOREST, font=get_font(22, bold=True))
    draw.text((px + pw - 90, cy + 155), "6 days remaining", fill=(180, 80, 0), font=get_font(20, bold=True), anchor="rm")
    draw.text((px + 90, cy + 190), "Reward: +500 points automatically added", fill=GOLD, font=get_font(20, bold=True))

    # Goal 2: Spend
    cy += 265
    g2 = (px + 50, cy, px + pw - 50, cy + 235)
    draw_rounded_rect(draw, g2, 24, fill=CREAM, outline=LINE, width=2)
    draw.text((px + 90, cy + 28), "Goal: Spend ₹25,000 this Month", fill=SOIL, font=get_font(28, bold=True))
    draw.text((px + 90, cy + 65), "Unlock 1,000 bonus points on plywood purchases", fill=MUTED, font=get_font(20))
    draw_rounded_rect(draw, (px + 90, cy + 110, px + pw - 90, cy + 135), 12, fill=WHITE)
    draw_rounded_rect(draw, (px + 90, cy + 110, px + 620, cy + 135), 12, fill=FOREST)
    draw.text((px + 90, cy + 155), "₹18,000 of ₹25,000 done (72%)", fill=FOREST, font=get_font(22, bold=True))
    draw.text((px + pw - 90, cy + 155), "12 days left", fill=(180, 80, 0), font=get_font(20, bold=True), anchor="rm")
    draw.text((px + 90, cy + 190), "Reward: +1,000 points upon completion", fill=GOLD, font=get_font(20, bold=True))

    # Bonus Offer
    cy += 265
    g3 = (px + 50, cy, px + pw - 50, cy + 160)
    draw_rounded_rect(draw, g3, 24, fill=(255, 251, 235), outline=GOLD, width=2)
    draw.text((px + 90, cy + 30), "Special Brand Bonus: Century Plywood", fill=(180, 100, 0), font=get_font(24, bold=True))
    draw.text((px + 90, cy + 70), "Get 50 extra points on every sheet of Century Ply", fill=SOIL, font=get_font(20))
    draw.text((px + 90, cy + 110), "Valid till end of month at Sharma Hardware", fill=MUTED, font=get_font(18))

    out = os.path.join(OUTPUT_DIR, "screen_4_perks.png")
    img.save(out, "PNG")
    print("Saved:", out)

# ------------------------------------------------------------------------------
# SCREEN 5: Redeem & Gifts
# ------------------------------------------------------------------------------
def make_screen_5():
    w, h = 1080, 2400
    img = create_gradient_bg(w, h, (10, 26, 8), (22, 51, 0))
    draw = ImageDraw.Draw(img)
    draw_top_marketing(draw, "FLEXIBLE PAYOUTS", "Cash, UPI & Gift Redemptions", "Customers redeem points directly at the counter", "green")
    
    px, py, pw, ph = 80, 390, 920, 1930
    draw_phone_frame(draw, px, py, pw, ph)

    cy = py + 75
    draw.text((px + 50, cy + 20), "<  Redeem points", fill=SOIL, font=get_font(30, bold=True))
    draw.text((px + 50, cy + 65), "Sharma Hardware & Ply", fill=MUTED, font=get_font(22))

    cy += 120
    b_card = (px + 50, cy, px + pw - 50, cy + 175)
    draw_rounded_rect(draw, b_card, 24, fill=CREAM, outline=LINE, width=2)
    draw.text((px + 90, cy + 30), "AVAILABLE REDEEMABLE BALANCE", fill=MUTED, font=get_font(20, bold=True))
    draw.text((px + 90, cy + 65), "2,450 pts", fill=FOREST, font=get_font(52, bold=True))
    draw.text((px + 380, cy + 85), "= ₹2,450.00 (₹1.00 / pt)", fill=GOLD, font=get_font(26, bold=True))

    cy += 205
    draw.text((px + 50, cy), "Choose Payout Method", fill=SOIL, font=get_font(30, bold=True))

    cy += 45
    m1 = (px + 50, cy, px + pw - 50, cy + 115)
    draw_rounded_rect(draw, m1, 22, fill=WHITE, outline=FOREST, width=3)
    draw.text((px + 90, cy + 40), "Cash Payout at Counter", fill=SOIL, font=get_font(28, bold=True))
    draw.ellipse([(px + pw - 90, cy + 35), (px + pw - 65, cy + 60)], fill=FOREST)

    cy += 135
    m2 = (px + 50, cy, px + pw - 50, cy + 115)
    draw_rounded_rect(draw, m2, 22, fill=WHITE, outline=LINE, width=2)
    draw.text((px + 90, cy + 28), "Instant UPI Transfer", fill=SOIL, font=get_font(28, bold=True))
    draw.text((px + 90, cy + 68), "UPI ID: ramesh@oksbi (Verified)", fill=MUTED, font=get_font(20))
    draw.ellipse([(px + pw - 90, cy + 35), (px + pw - 65, cy + 60)], fill=None, outline=MUTED, width=2)

    # Gift Catalogue
    cy += 150
    draw.text((px + 50, cy), "Or Choose from Gift Catalog", fill=SOIL, font=get_font(30, bold=True))

    gifts = [
        ("Stanley 24-Pocket Heavy Tool Bag", "500 pts"),
        ("Bosch GSB 500W Impact Drill Kit", "3,000 pts"),
        ("Stainless Steel 1.8L Electric Kettle", "750 pts"),
        ("Bosch 4-Inch Angle Grinder", "2,200 pts"),
    ]
    for name, cost in gifts:
        cy += 45
        g_box = (px + 50, cy, px + pw - 50, cy + 95)
        draw_rounded_rect(draw, g_box, 18, fill=CREAM, outline=LINE, width=2)
        draw.text((px + 80, cy + 20), name, fill=SOIL, font=get_font(24, bold=True))
        draw.text((px + 80, cy + 55), cost, fill=FOREST, font=get_font(22, bold=True))
        draw_rounded_rect(draw, (px + pw - 180, cy + 25, px + pw - 80, cy + 70), 16, fill=WHITE, outline=LINE)
        draw.text((px + pw - 130, cy + 47), "Claim", fill=FOREST, font=get_font(20, bold=True), anchor="mm")
        cy += 65

    cy = py + ph - 145
    cta = (px + 50, cy, px + pw - 50, cy + 105)
    draw_rounded_rect(draw, cta, 24, fill=GOLD)
    draw.text(((cta[0] + cta[2]) // 2, (cta[1] + cta[3]) // 2), "Redeem Points Now", fill=SOIL, font=get_font(32, bold=True), anchor="mm")

    out = os.path.join(OUTPUT_DIR, "screen_5_redeem.png")
    img.save(out, "PNG")
    print("Saved:", out)

# ------------------------------------------------------------------------------
# SCREEN 6: Built for Trade Pros & Shops
# ------------------------------------------------------------------------------
def make_screen_6():
    w, h = 1080, 2400
    img = create_gradient_bg(w, h, (10, 25, 8), (22, 51, 0))
    draw = ImageDraw.Draw(img)
    draw_top_marketing(draw, "DEDICATED NETWORK", "Built for Shops & Site Experts", "Carpenters, painters, plumbers & contractors", "green")
    
    px, py, pw, ph = 80, 390, 920, 1930
    draw_phone_frame(draw, px, py, pw, ph)

    cy = py + 90
    if os.path.exists(LOGO_PATH):
        logo = Image.open(LOGO_PATH).convert("RGBA")
        lw = 320
        lh = int(logo.height * (lw / logo.width))
        logo = logo.resize((lw, lh), Image.Resampling.LANCZOS)
        img.paste(logo, (px + (pw - lw) // 2, cy), logo)
        cy += lh + 35
    else:
        draw.text((px + pw//2, cy), "Mere Points", fill=FOREST, font=get_font(52, bold=True), anchor="mm")
        cy += 80

    draw.text((px + pw//2, cy), "Loyalty that brings your Site Experts back.", fill=SOIL, font=get_font(32, bold=True), anchor="mm")
    draw.text((px + pw//2, cy + 42), "Points on every bill for building material shops", fill=MUTED, font=get_font(24), anchor="mm")

    cy += 105
    btn_g = (px + 70, cy, px + pw - 70, cy + 105)
    draw_rounded_rect(draw, btn_g, 22, fill=WHITE, outline=LINE, width=2)
    draw.text((px + 120, cy + 52), "G", fill=(219, 68, 55), font=get_font(38, bold=True), anchor="mm")
    draw.text((px + pw//2, cy + 52), "Login with Gmail", fill=SOIL, font=get_font(28, bold=True), anchor="mm")

    cy += 135
    draw.text((px + 70, cy), "Or login with Mobile Number", fill=MUTED, font=get_font(22, bold=True))
    cy += 30
    inp_m = (px + 70, cy, px + pw - 70, cy + 105)
    draw_rounded_rect(draw, inp_m, 22, fill=CREAM, outline=LINE, width=2)
    draw.text((px + 100, cy + 52), "+91  Enter 10-digit mobile number", fill=MUTED, font=get_font(26), anchor="lm")

    cy += 150
    draw.text((px + 70, cy), "Select Your Trade / Profession", fill=SOIL, font=get_font(28, bold=True))
    cy += 45

    badges = [
        ("Carpenter", True), ("Painter", False), ("Contractor", False),
        ("Electrician", False), ("Plumber", False), ("Interior Designer", False),
        ("Mason (Mistri)", False), ("Tile Fitter", False), ("POP / Ceiling", False),
        ("Welder / Fab", False), ("Kitchen Fitter", False), ("Shop Owner", True),
    ]
    bx, by = px + 70, cy
    col = 0
    for name, selected in badges:
        bw = 240
        bh = 70
        b_box = (bx, by, bx + bw, by + bh)
        b_fill = FOREST if selected else WHITE
        b_text = WHITE if selected else SOIL
        draw_rounded_rect(draw, b_box, 20, fill=b_fill, outline=FOREST if selected else LINE, width=2)
        draw.text(((b_box[0] + b_box[2]) // 2, (b_box[1] + b_box[3]) // 2), name, fill=b_text, font=get_font(20, bold=True), anchor="mm")
        col += 1
        if col == 3:
            col = 0
            bx = px + 70
            by += 90
        else:
            bx += bw + 30

    # Key Benefits row at bottom
    cy = py + ph - 220
    draw.text((px + pw//2, cy), "Why building material shops choose Mere Points:", fill=SOIL, font=get_font(24, bold=True), anchor="mm")
    cy += 45
    benefits = [
        "✓ Instant Counter Payouts",
        "✓ Free SMS Alerts to Customers",
        "✓ Zero POS Hardware Required",
    ]
    for b in benefits:
        draw.text((px + pw//2, cy), b, fill=FOREST, font=get_font(20, bold=True), anchor="mm")
        cy += 35

    out = os.path.join(OUTPUT_DIR, "screen_6_trade_pros.png")
    img.save(out, "PNG")
    print("Saved:", out)

if __name__ == "__main__":
    make_screen_1()
    make_screen_2()
    make_screen_3()
    make_screen_4()
    make_screen_5()
    make_screen_6()
