"""Export one self-contained static Blender asset. Run inside Blender."""

import argparse
from pathlib import Path
import sys

import bpy


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--preset", choices=["static-glb"], required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])

    if args.output.suffix.lower() != ".glb" or not args.output.is_absolute():
        parser.error("--output must be an absolute .glb path")
    if not any(obj.type == "MESH" and obj.data.polygons for obj in bpy.context.scene.objects):
        raise ValueError("The active scene contains no mesh with faces.")
    if bpy.data.libraries:
        raise ValueError("Linked Blender libraries are not supported; make dependencies local.")
    for image in bpy.data.images:
        if image.source in {"FILE", "TILED", "MOVIE", "SEQUENCE"} and not image.packed_files:
            raise ValueError(f"External image is not packed into the .blend: {image.name}")

    result = bpy.ops.export_scene.gltf(
        filepath=str(args.output),
        export_format="GLB",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_apply=True,
    )
    if "FINISHED" not in result:
        raise RuntimeError(f"Blender GLB export did not finish: {result}")


if __name__ == "__main__":
    main()
