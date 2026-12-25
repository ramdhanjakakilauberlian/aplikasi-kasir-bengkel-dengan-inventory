#!/usr/bin/env python3
"""Buat poster QR antrian (A4, 300 dpi) -> poster-antrian.png dan .pdf.
Pakai: pip install qrcode pillow ; python buat_poster.py [URL] [font.ttf]"""
import os, sys
import qrcode
from PIL import Image, ImageDraw, ImageFont

URL = sys.argv[1] if len(sys.argv) > 1 else "https://kilauberlian.com/antri"
FONT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "PlusJakartaSans.ttf")
HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(HERE, "..", "sistem-bengkel", "img", "logo-v2.png")
W, H = 2480, 3508
DARK, RED, INK, MUTED, BG = (17, 17, 20), (224, 49, 47), (24, 24, 27), (82, 82, 91), (244, 244, 245)


def font(size, weight=700):
    for cand in (FONT, "arialbd.ttf", "DejaVuSans-Bold.ttf"):  # Plus Jakarta Sans (OFL) if present, else a system font
        try:
            f = ImageFont.truetype(cand, size)
            break
        except OSError:
            continue
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


def center(d, y, text, f, fill):
    w = d.textlength(text, font=f)
    d.text(((W - w) / 2, y), text, font=f, fill=fill)


img = Image.new("RGB", (W, H), "white")
d = ImageDraw.Draw(img)
# header band
d.rectangle([0, 0, W, 760], fill=DARK)
logo = Image.open(LOGO).convert("RGBA")
logo.thumbnail((300, 300))
disc = Image.new("RGBA", (340, 340), (0, 0, 0, 0))
ImageDraw.Draw(disc).ellipse([0, 0, 339, 339], fill="white")
disc.alpha_composite(logo, ((340 - logo.width) // 2, (340 - logo.height) // 2))
img.paste(disc, ((W - 340) // 2, 110), disc)
f_brand = font(120, 800)
t1, t2 = "KILAU BERLIA", "N"
w1, w2 = d.textlength(t1, font=f_brand), d.textlength(t2, font=f_brand)
x = (W - w1 - w2) / 2
d.text((x, 485), t1, font=f_brand, fill="white")
d.text((x + w1, 485), t2, font=f_brand, fill=RED)
center(d, 640, "BENGKEL MOBIL", font(52, 600), (161, 161, 170))

# title
center(d, 880, "AMBIL NOMOR ANTRIAN", font(150, 800), INK)
center(d, 1070, "Scan QR ini dengan kamera HP Anda", font(78, 500), MUTED)

# QR
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, box_size=10, border=2)
qr.add_data(URL)
qr.make(fit=True)
q = qr.make_image(fill_color=DARK, back_color="white").convert("RGB").resize((1400, 1400), Image.NEAREST)
qx, qy = (W - 1400) // 2, 1230
d.rounded_rectangle([qx - 50, qy - 50, qx + 1450, qy + 1450], radius=60, outline=RED, width=16)
img.paste(q, (qx, qy))
# logo in the middle of the QR (error correction H keeps it readable)
mid = disc.resize((250, 250))
img.paste(mid, (qx + 700 - 125, qy + 700 - 125), mid)

# steps
y = 2780
steps = [("1", "Scan QR"), ("2", "Isi data mobil"), ("3", "Tunggu dipanggil")]
cw = W // 3
for i, (n, label) in enumerate(steps):
    cx = cw * i + cw // 2
    d.ellipse([cx - 70, y, cx + 70, y + 140], fill=RED)
    fn = font(90, 800)
    d.text((cx - d.textlength(n, font=fn) / 2, y + 12), n, font=fn, fill="white")
    fl = font(62, 700)
    d.text((cx - d.textlength(label, font=fl) / 2, y + 175), label, font=fl, fill=INK)

d.rectangle([0, 3200, W, H], fill=BG)
center(d, 3255, "Tidak bisa scan? Buka", font(56, 500), MUTED)
center(d, 3340, URL.replace("https://", ""), font(74, 800), INK)

out = os.path.join(HERE, "poster-antrian")
img.save(out + ".png", dpi=(300, 300))
img.save(out + ".pdf", resolution=300)
print("OK:", out + ".png", out + ".pdf", "->", URL)
