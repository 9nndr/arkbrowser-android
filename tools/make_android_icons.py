from PIL import Image, ImageDraw
import os

BASE = "/workspace/arkbrowser-android/app/src/main/res/"

def globe(size, pad_ratio=0.0):
    """Draw the ArkBrowser globe on a transparent square canvas."""
    S = 1024
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    grad = Image.new("RGB", (S, S))
    d = ImageDraw.Draw(grad)
    c1 = (79, 70, 229)
    c2 = (6, 182, 212)
    for y in range(S):
        t = y / (S - 1)
        d.line([(0, y), (S, y)], fill=(
            int(c1[0] + (c2[0] - c1[0]) * t),
            int(c1[1] + (c2[1] - c1[1]) * t),
            int(c1[2] + (c2[2] - c1[2]) * t),
        ))
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.225), fill=255)
    img.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(img)
    cx, cy = S / 2, S / 2
    R = S * 0.30
    lw = int(S * 0.058)
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(255, 255, 255, 255), width=lw)
    d.ellipse([cx - R, cy - R * 0.34, cx + R, cy + R * 0.34], outline=(255, 255, 255, 235), width=int(lw * 0.62))
    d.ellipse([cx - R * 0.42, cy - R, cx + R * 0.42, cy + R], outline=(255, 255, 255, 235), width=int(lw * 0.62))
    d.line([cx - R, cy, cx + R, cy], fill=(255, 255, 255, 235), width=int(lw * 0.62))

    if pad_ratio:
        # adaptive-icon foreground: keep the globe inside the safe zone
        inner = int(S * (1 - 2 * pad_ratio))
        small = img.resize((inner, inner), Image.LANCZOS)
        canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        canvas.paste(small, ((S - inner) // 2, (S - inner) // 2), small)
        img = canvas
    return img.resize((size, size), Image.LANCZOS)


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)
    print("wrote", path)


# legacy launcher icons
for folder, size in [("mipmap-mdpi", 48), ("mipmap-hdpi", 72), ("mipmap-xhdpi", 96),
                     ("mipmap-xxhdpi", 144), ("mipmap-xxxhdpi", 192)]:
    save(globe(size), BASE + folder + "/ic_launcher.png")
    save(globe(size), BASE + folder + "/ic_launcher_round.png")

# adaptive icon foreground (108dp canvas, globe inset for the safe zone)
for folder, size in [("mipmap-mdpi", 108), ("mipmap-hdpi", 162), ("mipmap-xhdpi", 216),
                     ("mipmap-xxhdpi", 324), ("mipmap-xxxhdpi", 432)]:
    save(globe(size, pad_ratio=0.16), BASE + folder + "/ic_launcher_foreground.png")
