"""Inspect the frozen frame pairs from the tracer-flight and rear-smoke Clay renders."""
from pathlib import Path

from PIL import Image, ImageChops

frames = Path(__file__).resolve().parents[1] / ".agents" / "render"


def changed_pixels(name, threshold):
    with Image.open(frames / f"{name}.png") as effect, Image.open(frames / f"{name}-reference.png") as reference:
        delta = ImageChops.difference(effect.convert("RGB"), reference.convert("RGB"))
    r, g, b = delta.split()
    return ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v >= threshold else 0)


tracers = changed_pixels("tracer-flight", 100)
if tracers.histogram()[255] < 120 * tracers.height / 720:
    raise SystemExit("Too little high-contrast gunfire survives the gameplay compositor")

smoke = changed_pixels("rear-smoke", 10)
bounds = smoke.getbbox()
if not bounds or not smoke.width * .10 < bounds[2] - bounds[0] < smoke.width * .25:
    raise SystemExit("The rear-view exhaust should form a short, visible trail")

print("Visible tracer pixels:", tracers.histogram()[255], "Rear-view smoke span:", bounds[2] - bounds[0], "px")
