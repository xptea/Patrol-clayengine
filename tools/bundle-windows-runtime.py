"""Pack a Clay Windows build for the single-file Patrol launcher."""

import json
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(sys.argv[1])
output = Path(sys.argv[2])
terrain = {"fjord.txt", "lake.txt", "mesa.txt", "strait.txt"}


def embedded_terrain(path):
    # world.ts imports all four maps as raw strings in game.artifact.
    return path.parent.as_posix() == "Patrol_data/assets/terrain" and path.name in terrain


with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=9) as bundle:
    for file in sorted(root.rglob("*")):
        path = file.relative_to(root)
        if not file.is_file() or embedded_terrain(path):
            continue
        if path.as_posix() == "Patrol_data/files.json":
            paths = json.loads(file.read_text(encoding="utf-8"))
            included = [
                entry for entry in paths
                if not embedded_terrain(Path("Patrol_data", entry))
            ]
            bundle.writestr(path.as_posix(), json.dumps(included, separators=(",", ":")))
        else:
            bundle.write(file, path.as_posix())
