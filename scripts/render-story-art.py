"""Run with Blender in background. Pass the directory for the five PNGs after --."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

output = Path(sys.argv[sys.argv.index("--") + 1])


def surface(name, color, metal=0.0, roughness=0.3, glow=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Emission Color"].default_value = (*color, 1)
    shader.inputs["Emission Strength"].default_value = glow
    return mat


def finish(obj, material, bevel=0, smooth=False):
    obj.data.materials.append(material)
    if bevel:
        edge = obj.modifiers.new("Rounded machined edges", "BEVEL")
        edge.width = bevel
        edge.segments = 4
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    if smooth:
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    return obj


def box(location, size, material, bevel=0.1, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler = rotation
    return finish(obj, material, bevel)


def ring(location, major, minor, material, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=64, minor_segments=16, location=location,
                                    rotation=rotation, major_radius=major, minor_radius=minor)
    return finish(bpy.context.object, material, smooth=True)


def disc(location, radius, depth, material, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=depth,
                                        location=location, rotation=rotation)
    return finish(bpy.context.object, material, 0.05, True)


def ball(location, radius, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=radius, location=location)
    return finish(bpy.context.object, material, smooth=True)


def lighting(location, power, size, color):
    bpy.ops.object.light_add(type="AREA", location=location)
    lamp = bpy.context.object
    lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
    lamp.data.energy, lamp.data.shape, lamp.data.size = power, "DISK", size
    lamp.data.color = color


def model(chapter):
    dark = surface("Blue-black ceramic", (0.027, 0.039, 0.073), 0.55, 0.24)
    silver = surface("Brushed nickel", (0.42, 0.51, 0.67), 0.72)
    pearl = surface("Porcelain", (0.89, 0.94, 1.0), 0.23)
    orange = surface("Vermilion enamel", (0.93, 0.14, 0.047), 0.43, 0.23)
    blue = surface("Periwinkle anodized metal", (0.19, 0.25, 0.94), 0.59, 0.24)
    pink = surface("Raspberry lacquer", (0.89, 0.095, 0.33), 0.37, 0.25)
    lime = surface("Lime polymer", (0.50, 0.88, 0.07), 0.32, 0.28)
    gold = surface("Electrum", (1, 0.48, 0.055), 0.7, 0.22)
    lit = surface("Warm light", (1.0, 0.62, 0.22), 0.15, 0.22, 1.4)
    upright = (math.pi / 2, 0, 0)

    if chapter == 0:
        for index, (z, angle, mat) in enumerate([(-0.72, -0.23, dark), (-0.10, 0.12, orange), (0.52, -0.13, silver)]):
            box((0, 0, z), (2.85, 1.85, 0.51), mat, 0.16, (0, 0, angle))
            for x in [-0.81, -0.40, 0.01]:
                box((x, -0.91, z), (0.23, 0.055, 0.09), lit if index == 1 else dark, 0.03)
        box((0, 0, 0.84), (1.48, 1.02, 0.13), dark, 0.065, (0, 0, -0.13))
        for x in [-0.47, -0.15, 0.17, 0.49]:
            box((x, -0.02, 0.92), (0.10, 0.66, 0.05), orange, 0.02, (0, 0, -0.13))
    elif chapter == 1:
        ring((0, 0, -0.72), 1.32, 0.16, dark)
        ring((0, 0, -0.57), 1.31, 0.037, silver)
        for i, height in enumerate((0.48, 0.95, 1.48, 2.22, 1.76, 1.05, 0.56)):
            x = (i - 3) * 0.39
            box((x, 0, -0.68 + height / 2), (0.26, 0.63, height), blue if i % 2 else pearl, 0.095)
        ball((0, 0, 1.78), 0.14, lit)
    elif chapter == 2:
        box((0, 0, -0.12), (2.77, 1.54, 1.94), pink, 0.33)
        box((0, -0.79, 0.05), (2.34, 0.24, 1.00), dark, 0.23)
        for x in [-0.52, 0.52]:
            ring((x, -0.935, 0.07), 0.24, 0.055, silver, upright)
            disc((x, -0.945, 0.07), 0.115, 0.09, lit, upright)
        for x in [-1.37, 1.37]:
            ball((x, 0, -0.14), 0.27, silver)
        disc((0, 0.1, 1.04), 0.09, 0.56, silver)
        ball((0, 0.1, 1.37), 0.17, lit)
    elif chapter == 3:
        for loc, angle, mat in [((-0.57, 0.24, 0.17), -0.30, blue),
                                ((0.68, 0.16, 0.10), 0.33, silver),
                                ((0, -0.36, 0), -0.10, lime)]:
            box(loc, (1.62, 0.22, 2.34), mat, 0.12, (0, angle, 0))
        box((0, -0.49, -0.02), (1.30, 0.045, 1.24), dark, 0.05, (0, -0.10, 0))
        ring((0, -0.54, 0.02), 0.38, 0.055, lime, upright)
        box((0, -0.54, 0.02), (0.29, 0.035, 0.29), pearl, 0.035, (0, math.pi / 4, 0))
        for z in [-0.87, 0.84]:
            box((0, -0.50, z), (1.18, 0.03, 0.045), dark, 0.012, (0, -0.10, 0))
    else:
        disc((0, 0, 0), 1.15, 0.38, gold, upright)
        ring((0, -0.24, 0), 0.94, 0.10, pearl, upright)
        disc((0, -0.26, 0), 0.78, 0.10, dark, upright)
        for i in range(6):
            angle = i * math.pi / 3
            box((0.29 * math.sin(angle), -0.34, 0.29 * math.cos(angle)),
                (0.13, 0.07, 0.62), gold, 0.045, (0, angle, 0))
        ring((0, 0, 0), 1.40, 0.044, gold, (0.38, 0.36, 0.16))
        ball((1.24, -0.57, -0.31), 0.13, lit)


for chapter in range(5):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x = scene.render.resolution_y = 470
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.37
    lighting((-3, -5, 6), 1050, 4.5, (1, 0.84, 0.71))
    lighting((4, -1, 4), 850, 3.3, (0.55, 0.72, 1))
    lighting((0, 4, 4), 1150, 2.5, (1, 0.45, 0.22))
    model(chapter)
    camera_location = (5.0, -8, 5.2) if chapter < 2 else (3.0, -9, 3.8)
    bpy.ops.object.camera_add(location=camera_location)
    camera = bpy.context.object
    camera.rotation_euler = (-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 4.0
    scene.camera = camera
    scene.render.filepath = str(output / f"art-{chapter}.png")
    bpy.ops.render.render(write_still=True)
