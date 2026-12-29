"""ถ่ายภาพกล่องดีวีดีกับชั้นจากไฟล์ .glb ที่จะเข้าโปรแกรม ไว้ตรวจทุกมุมหลังปั้น (BUGS ข้อ 1382)

ใช้: blender -b --factory-startup -P scripts/blender/preview_dvd.py -- <โฟลเดอร์ .glb> <โฟลเดอร์รูปปกปลอม> <โฟลเดอร์ภาพผล> [เลขภาพที่เอา เช่น 46]
รูปปกปลอมชื่อ 0.png 1.png ... วาดจาก scripts/lib/fake-jacket.mjs · สันอยู่ที่ 0.4744 ถึง 0.5257 ของความกว้างรูป
"""

import math
import os
import sys

import bpy
from mathutils import Vector

SRC, ART, OUT, *ONLY = sys.argv[sys.argv.index("--") + 1 :]
SPINE = (0.4744, 0.5257)
REGION = {"art-back": (0, SPINE[0]), "art-spine": SPINE, "art-front": (SPINE[1], 1)}


def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name))
    return {o.name.split(".")[0]: o for o in set(bpy.data.objects) - before}


def art(i, part):
    """วัสดุรูปปกเฉพาะช่วงของด้านนั้น"""
    key = f"{part}-{i}"
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Roughness"].default_value = 0.35
    p.inputs["Coat Weight"].default_value = 0.6
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(os.path.join(ART, f"{i}.png"), check_existing=True)
    uv, mp = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeMapping")
    a, b = REGION.get(part, (SPINE[1], 1))
    if part == "disc-label":
        # วงกลมจากส่วนบนของปกหน้า สูงเท่ากว้าง
        mp.inputs["Location"].default_value = (a, 1 - (b - a) * 800 / 538, 0)
        mp.inputs["Scale"].default_value = (b - a, (b - a) * 800 / 538, 1)
    else:
        mp.inputs["Location"].default_value = (a, 0, 0)
        mp.inputs["Scale"].default_value = (b - a, 1, 1)
    nt.links.new(uv.outputs["UV"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    return m


def clone(parts, names, root):
    made = {}
    for n in names:
        o = parts[n].copy()
        o.data = parts[n].data.copy() if o.data else None
        bpy.context.collection.objects.link(o)
        made[n] = o
    for n, o in made.items():
        par = parts[n].parent
        o.parent = made.get(par.name.split(".")[0]) if par else root
        if not o.parent:
            o.parent = root
    return made


def case(parts, i, at, turn=0.0, lid=0.0):
    root = bpy.data.objects.new("root", None)
    bpy.context.collection.objects.link(root)
    root.location, root.rotation_euler = at, (0, 0, math.radians(turn))
    got = clone(parts, list(parts), root)
    for n in (*REGION, "disc-label"):
        got[n].data.materials[0] = art(i, n)
    # สันกับฝาพับคนละรอย รอยละครึ่งของมุมทั้งหมด
    for n in ("case-spine", "case-lid"):
        got[n].rotation_mode = "XYZ"
        got[n].rotation_euler = (0, 0, -math.radians(lid / 2))
    return got


def light(kind, at, energy, size, color=(1, 1, 1), look=(0, 0, 0)):
    d = bpy.data.lights.new("l", kind)
    d.energy, d.color = energy, color
    if kind == "AREA":
        d.size = size
    o = bpy.data.objects.new("l", d)
    o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


def shoot(name, eye, look, lens=60, size=(1200, 800)):
    if ONLY and name[0] not in ONLY[0]:
        return
    s = bpy.context.scene
    cam = bpy.data.cameras.new("c")
    cam.lens, cam.clip_end = lens, 2000
    o = bpy.data.objects.new("c", cam)
    o.location = eye
    o.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = size
    s.render.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)


def fresh(bg=(0.055, 0.045, 0.05)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising = 24, True
    s.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*bg, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    s.world = w


def hide(parts):
    for o in parts.values():
        o.hide_render = True


os.makedirs(OUT, exist_ok=True)

# กล่องปิดสองมุม กล่องเปิด
fresh((0.35, 0.33, 0.34))
P = load("case.glb")
light("AREA", (-30, -45, 40), 42000, 22)
light("AREA", (40, -30, 10), 14000, 30, (1, 0.9, 0.85))
case(P, 0, (-11, 0, 0), turn=32)
case(P, 1, (9, 0, 0), turn=-28)
case(P, 2, (28, 0, 0), turn=205)
hide(P)
shoot("1-closed.png", (8, -78, 12), (8, 0, 0), 55)

fresh((0.35, 0.33, 0.34))
P = load("case.glb")
light("AREA", (-30, -45, 40), 42000, 22)
light("AREA", (40, -30, 10), 14000, 30, (1, 0.9, 0.85))
case(P, 4, (7.4, 0, 0), lid=176)
hide(P)
shoot("2-open.png", (6, -62, 14), (0, 0, 0), 55)
shoot("3-open-close.png", (18, -26, 10), (7, 0, 0), 55)
shoot("7-hinge.png", (-2, -20, 9), (0, 0, 5), 50)
shoot("8-latch.png", (3, -15, 9), (13, 0, 4.6), 50)

# เปิดครึ่งทาง เห็นสันกำลังพับ
fresh((0.35, 0.33, 0.34))
P = load("case.glb")
light("AREA", (-30, -45, 40), 42000, 22)
light("AREA", (40, -30, 10), 14000, 30, (1, 0.9, 0.85))
case(P, 4, (3, 0, 0), turn=-20, lid=80)
hide(P)
shoot("9-half.png", (-14, -50, 30), (0, -3, 0), 55)

# ชั้นสามแบบ สองแถว
if ONLY and not set(ONLY[0]) & set("456"):
    sys.exit()
for k, kind in enumerate(("wood", "plain", "steel")):
    fresh((0.10, 0.09, 0.095))
    P, S = load("case.glb"), load("shelf.glb")
    pieces = [n for n in S if n.startswith(kind + "-")]
    for row in range(2):
        for m in range(2):
            root = bpy.data.objects.new("r", None)
            bpy.context.collection.objects.link(root)
            root.location = (-60 + m * 60, 0, -row * 24)
            clone(S, [n for n in pieces if not n.endswith("-end")], root)
        for x in (-46, 48):
            root = bpy.data.objects.new("r", None)
            bpy.context.collection.objects.link(root)
            root.location = (x, 0, -row * 24)
            clone(S, [kind + "-end"], root)
        for n in range(58 if row else 44):
            i = (n * 5 + row * 3) % 12
            if row == 0 and n == 30:
                continue
            case(P, i, (-44 + n * 1.46, -1.2, 9.52 - row * 24), turn=90)
    case(P, 3, (4, -15, 9.8), turn=28)
    hide(P)
    hide(S)
    light("AREA", (-40, -80, 60), 90000, 40, (1, 0.93, 0.86), (0, 0, -8))
    light("AREA", (60, -70, 20), 30000, 40, (0.9, 0.93, 1), (0, 0, -8))
    shoot(f"{4 + k}-{kind}.png", (8, -118, 14), (2, 0, -3), 50, (1400, 800))
print("DONE")
