"""เตรียมโมเดลผู้หญิงของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 1328)

ต้นฉบับ Woman Dress 2 โดย Ali Şahan Yalçın สิทธิ์ CC BY 4.0
https://sketchfab.com/3d-models/woman-dress-2-750b068dfbcf4a27932ea3d3f742ab9b

ใช้: blender -b --factory-startup -P scripts/blender/prepare_woman.py -- <woman_dress_2.glb> <โฟลเดอร์ปลายทาง> [ไฟล์ .blend]
เปลี่ยนกระโปรงบานเป็นกระโปรงดินสอ หุบแขนลงข้างตัว ตัดผิวที่เสื้อผ้าบัง ย่อให้สูง 158 cm ลดขนาดภาพผิว แล้วส่งออก woman.glb
กับ woman.json รอบอก เอว สะโพก ที่วัดได้พร้อมระดับความสูงของแต่ละรอบ · แกน z ขึ้น หน้าหัน -y
"""

import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :]
SRC, OUT = ARGS[0], ARGS[1]
BLEND = ARGS[2] if len(ARGS) > 2 else None
HEIGHT = 158.0
# ส้นรองเท้ายกตัวขึ้น ส่วนสูงวัดเท้าเปล่า หน่วยตามต้นฉบับ (มิลลิเมตร)
HEEL = 95.0
TEXTURE = 1024

# ชื่อวัสดุในต้นฉบับ กับชื่อชิ้นที่โปรแกรมใช้
NAMES = {
    "Material13454": "skin-face",
    "Material13458": "skin-torso",
    "Material13462": "skin-arms",
    "Material13466": "skin-legs",
    "Cotton_Oxford_FCL1PSC011_FRONT_4174": "top",
    "Material13473": "eye-l",
    "Material13480": "eye-r",
    "Material13486": "lash-l",
    "Material13493": "lash-r",
    "Material13385": "hair",
    "dummySG1SG1": "shoe-l-body",
    "HEELSG1SG1": "shoe-l-heel",
    "W_Shoes_skinSG1SG1SG1": "shoe-l-lining",
    "shoes_r_Shape__0": "shoe-r",
}


def hull(p):
    """เส้นรอบนอกแบบขึงผ้าของจุดบนระนาบ"""
    p = sorted(map(tuple, p))

    def half(q):
        out = []
        for c in q:
            while len(out) > 1 and (
                (out[-1][0] - out[-2][0]) * (c[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (c[0] - out[-2][0]) <= 0
            ):
                out.pop()
            out.append(c)
        return out[:-1]

    return np.array(half(p) + half(p[::-1]))


def outline(objects, z, wide):
    """เส้นรอบนอกของตัวที่ความสูงหนึ่ง"""
    pts = []
    for o in objects:
        vs = o.data.vertices
        for e in o.data.edges:
            a, b = (vs[i].co for i in e.vertices)
            if (a.z - z) * (b.z - z) < 0:
                p = a.lerp(b, (z - a.z) / (b.z - a.z))
                if abs(p.x) < wide:
                    pts.append((p.x, p.y))
    return hull(pts)


def girth(objects, z, wide):
    """เส้นรอบวงแบบขึงสายวัด"""
    h = outline(objects, z, wide)
    return float(np.linalg.norm(h - np.roll(h, 1, 0), axis=1).sum())


def pencil_skirt(trunk, bottom=46.0, top=111.5, step=0.75, around=96):
    """กระโปรงดินสอ ขึงผ้ารอบตัวจากเอวถึงใต้เข่า เห็นแนวสะโพก (พี่กัน "ที่มันไม่บดบังสะโพก")"""
    zs = np.arange(bottom, top + 0.01, step)
    th = np.linspace(0, 2 * math.pi, around, endpoint=False)
    rings, mids = [], []
    for z in zs:
        h = outline(trunk, z, 19)
        mid = (h.min(0) + h.max(0)) / 2
        a, b = h - mid, np.roll(h, -1, 0) - mid
        r = np.zeros(around)
        for i, t in enumerate(th):
            d, e = (math.cos(t), math.sin(t)), b - a
            den = d[0] * e[:, 1] - d[1] * e[:, 0]
            den[np.abs(den) < 1e-9] = 1e-9
            u = (a[:, 0] * d[1] - a[:, 1] * d[0]) / den
            far = (a[:, 0] * e[:, 1] - a[:, 1] * e[:, 0]) / den
            r[i] = far[(far > 0) & (u >= -1e-6) & (u <= 1 + 1e-6)].max()
        rings.append(r)
        mids.append(mid)
    k = np.exp(-0.5 * (np.arange(-9, 10) / 3) ** 2)
    k /= k.sum()
    pull = lambda m: np.convolve(np.pad(m, 9, mode="edge"), k, "valid")
    rings, mids = np.apply_along_axis(pull, 0, np.array(rings)), np.apply_along_axis(pull, 0, np.array(mids))
    rings = rings + 0.9
    v = [
        (mids[i][0] + rings[i][j] * math.cos(t), mids[i][1] + rings[i][j] * math.sin(t), z)
        for i, z in enumerate(zs)
        for j, t in enumerate(th)
    ]
    f = [
        (i * around + j, i * around + (j + 1) % around, (i + 1) * around + (j + 1) % around, (i + 1) * around + j)
        for i in range(len(zs) - 1)
        for j in range(around)
    ]
    me = bpy.data.meshes.new("skirt")
    me.from_pydata([tuple(map(float, p)) for p in v], [], f)
    m = bpy.data.materials.new("skirt")
    m.use_nodes = True
    cloth = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    cloth.inputs["Base Color"].default_value = (0.022, 0.018, 0.024, 1)
    cloth.inputs["Roughness"].default_value = 0.72
    m.diffuse_color = (0.05, 0.045, 0.055, 1)
    me.materials.append(m)
    o = bpy.data.objects.new("skirt", me)
    bpy.context.scene.collection.objects.link(o)
    return o


def cut(o, hidden):
    """ตัดหน้าที่ทุกจุดถูกเสื้อผ้าบัง"""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(hidden(v.co) for v in f.verts)], context="FACES")
    bm.to_mesh(o.data)
    bm.free()


def smooth01(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def lower_arms(objects, degrees):
    """หมุนแขนลงรอบหัวไหล่ ผิวกับเสื้อช่วงรอยต่อหมุนตามทีละน้อย"""
    for s in (-1, 1):
        pivot = Vector((s * 13.3, 1.7, 136.0))
        along = Vector((s * 0.63, 0, -0.777))
        for o in objects:
            for v in o.data.vertices:
                if v.co.x * s <= 6:
                    continue
                d = v.co - pivot
                w = smooth01((d.dot(along) + 3.5) / 9.5)
                if o.name != "skin-arms":
                    # ลำตัวกับเสื้อใต้รักแร้อยู่ห่างแกนแขน ไม่ขยับตาม
                    w *= 1 - smooth01(((d - along * d.dot(along)).length - 5) / 3)
                if w:
                    v.co = pivot + Matrix.Rotation(s * math.radians(degrees) * w, 3, "Y") @ (v.co - pivot)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
    bpy.context.view_layer.update()
    parts = {}
    for o in [o for o in bpy.data.objects if o.type == "MESH"]:
        name = NAMES.get(o.data.materials[0].name)
        if not name:
            bpy.data.objects.remove(o)
            continue
        world = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        o.data.transform(world)
        if world.determinant() < 0:
            o.data.flip_normals()
        o.name = o.data.name = name
        parts[name] = o
    for o in [o for o in bpy.data.objects if o.type == "EMPTY"]:
        bpy.data.objects.remove(o)
    top = max(v.co.z for v in parts["hair"].data.vertices)
    low = min(v.co.z for o in parts.values() for v in o.data.vertices)
    mid = sum(sorted(v.co.x for v in parts["skin-torso"].data.vertices)[i] for i in (0, -1)) / 2
    fit = Matrix.Scale(HEIGHT / (top - low - HEEL), 4) @ Matrix.Translation((-mid, -20, -low))
    for o in parts.values():
        o.data.transform(fit)

    # วัดจากตัว ก่อนตัดผิวที่เสื้อผ้าบัง
    trunk = [parts["skin-torso"], parts["skin-legs"]]
    zs = np.arange(74, 130, 0.5)
    size = np.array([girth(trunk, z, 16.2) for z in zs])

    def level(lo, hi, pick):
        i = [k for k, z in enumerate(zs) if lo <= z <= hi]
        return i[int(pick(size[i]))]

    at = {"bust": level(114, 125, np.argmax), "waist": level(97, 110, np.argmin), "hip": level(80, 93, np.argmax)}
    meta = {
        "got": {"height": HEIGHT, **{k: round(float(size[i]), 1) for k, i in at.items()}},
        "levels": {k: round(float(zs[i]) / HEIGHT, 4) for k, i in at.items()},
    }

    parts["skirt"] = pencil_skirt(trunk)
    lower_arms([parts[k] for k in ("skin-arms", "skin-torso", "top")], 23)
    cut(parts["skin-torso"], lambda p: p.z < 128 and abs(p.x) < 13.5)
    cut(parts["top"], lambda p: p.z < 110)
    cut(parts["skin-legs"], lambda p: p.z > 50)
    for i in bpy.data.images:
        if max(i.size) > TEXTURE:
            i.scale(TEXTURE, TEXTURE)
    for o in parts.values():
        for p in o.data.polygons:
            p.use_smooth = True
        o.select_set(True)
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, "woman.glb"),
        export_format="GLB",
        use_selection=True,
        export_image_format="WEBP",
        export_image_quality=88,
        export_animations=False,
    )
    with open(os.path.join(OUT, "woman.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=1)
    print("WOMAN", meta, {k: len(o.data.vertices) for k, o in parts.items()})
    for m in bpy.data.materials:
        if m.users:
            print("MAT", m.name, m.surface_render_method, m.use_backface_culling)
    if BLEND:
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=BLEND)


main()
