"""Generate an original, self-contained ArtRelay chair or table fixture."""

import argparse
from pathlib import Path
import sys

import bpy


def box(name, location, scale, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)


parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--shape", choices=["chair", "table"], default="chair")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
output = args.output.resolve()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

wood = bpy.data.materials.new("Warm oak")
wood.diffuse_color = (0.48, 0.22, 0.08, 1.0)
wood.use_nodes = True
wood.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = wood.diffuse_color

if args.shape == "chair":
    box("Seat", (0, 0, 0.48), (0.52, 0.50, 0.08), wood)
    box("Backrest", (0, 0.23, 0.79), (0.52, 0.06, 0.30), wood)
    for x in (-0.21, 0.21):
        for y in (-0.21, 0.21):
            length = 0.76 if y > 0 else 0.46
            box(f"Leg {x} {y}", (x, y, length / 2), (0.06, 0.06, length), wood)
else:
    box("Top", (0, 0, 0.74), (1.20, 0.75, 0.08), wood)
    for x in (-0.53, 0.53):
        for y in (-0.30, 0.30):
            box(f"Leg {x} {y}", (x, y, 0.35), (0.08, 0.08, 0.70), wood)

bpy.ops.wm.save_as_mainfile(filepath=str(output))
