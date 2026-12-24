"""Writes lighter copies of every model to public/models/low for computers without a graphics card.

Run after build.py: blender -b -P model/lighten.py
"""
from pathlib import Path

import bpy

SOURCE = Path(__file__).resolve().parent.parent / "public/models"
TARGET = SOURCE / "low"
KEEP = 0.4
TARGET.mkdir(exist_ok=True)

for path in sorted(SOURCE.glob("*.glb")):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    before = after = 0
    for item in [o for o in bpy.data.objects if o.type == "MESH"]:
        bpy.context.view_layer.objects.active = item
        before += len(item.data.polygons)
        # The file splits corners by colour and normal, and Decimate can't cross a split.
        weld = item.modifiers.new("weld", "WELD")
        weld.merge_threshold = 0.0008
        thin = item.modifiers.new("thin", "DECIMATE")
        thin.ratio = KEEP
        bpy.ops.object.modifier_apply(modifier="weld")
        bpy.ops.object.modifier_apply(modifier="thin")
        if item.data.has_custom_normals:
            with bpy.context.temp_override(object=item, active_object=item, selected_objects=[item]):
                bpy.ops.mesh.customdata_custom_splitnormals_clear()
        item.data.shade_flat()
        after += len(item.data.polygons)
    bpy.ops.export_scene.gltf(
        filepath=str(TARGET / path.name),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_yup=True,
    )
    print("LIGHT", path.name, before, after)
