"""Run from any directory with Python, Pillow and the Clay CLI installed."""
from pathlib import Path
import subprocess

from PIL import Image, ImageChops, ImageStat

project = Path(__file__).resolve().parents[1]
subprocess.run(["clay", "render", "tests/lake-motion.ts", "--size", "640x360"],
               cwd=project, check=True)
frames = project / ".agents/render/lake-motion"
area = (172, 144, 225, 161)  # Distant sunlit water in this fixed flight.


def water_strip(frame, dx=0):
    x0, y0, x1, y1 = area
    return frame.crop((x0 + dx, y0, x1 + dx, y1))


large_changes = 0
total = 0
previous = None
for index in range(8):
    with Image.open(frames / f"frame-{index}.png") as image:
        assert image.size == (640, 360)
        current = image.convert("L")
    if previous is None:
        sun = ImageStat.Stat(water_strip(current))
        flank = ImageStat.Stat(water_strip(current, -77))
        if sun.mean[0] - flank.mean[0] < 10 or sun.stddev[0] < 6:
            raise SystemExit("The lake has lost its sunlit reflection")
    else:
        # Match both frames at the halfway camera pose. Symmetric sampling
        # gives each the same filtering and cancels the fixed Bayer screen.
        before = Image.blend(water_strip(previous), water_strip(previous, 1), 0.5)
        after = Image.blend(water_strip(current), water_strip(current, -1), 0.5)
        counts = ImageChops.difference(before, after).histogram()
        large_changes += sum(counts[13:])
        total += sum(counts)
    previous = current

share = large_changes / total
print(f"Reflected light changing more than 12/255 per frame: {share:.1%}")
if share > 0.10:
    raise SystemExit("Excessive sparkle during a slow camera pan")
