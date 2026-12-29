"""ปั้นกล่องดีวีดี แผ่น และชั้นวางสามแบบ ของชั้นสันกล่องคลังหนังผู้ใหญ่ (BUGS ข้อ 1382)

ใช้: blender -b --factory-startup -P scripts/blender/make_dvd.py -- <โฟลเดอร์ปลายทาง>
ได้ case.glb (กล่องกับแผ่น) กับ shelf.glb (ชั้นไม้ร้านเช่า ชั้นเรียบ ชั้นเหล็กดำ) · ลายทุกลายคิดจากตัวเลขในไฟล์นี้ ไม่ใช้รูปของใคร
หน่วยเซนติเมตร · แกน z ขึ้น หน้าปกหัน -y สันอยู่ซ้าย จุดศูนย์กลางกล่องอยู่ที่ 0 · ชั้นหนึ่งท่อนยาว 60 cm ต่อกันได้ไม่เห็นรอย ผิวบนของแผ่นชั้นอยู่ที่ z = 0
"""

import math
import os
import sys

import bmesh
import bpy
import numpy as np

OUT = sys.argv[sys.argv.index("--") + 1]

# กล่องดีวีดีมาตรฐาน 135 x 190 x 14 mm · ปกกางใบจริง 273 x 183 mm ตรงกับรูปปก 800 x 538
W, H, D = 13.5, 19.0, 1.4
ART_H = 18.3
ART_W = 12.95
SPINE = 0.14
WALL = 0.13
MODULE = 60.0
RNG = np.random.default_rng(1382)


# ---------- ลาย ----------
def noise(h, w, sx, sy, power=1.0):
    """คลื่นสุ่มที่ต่อขอบกันสนิททั้งสองทาง sx sy คือความละเอียดตามแนวนอนกับแนวตั้ง"""
    f = np.fft.rfft2(RNG.standard_normal((h, w)))
    fy = np.fft.fftfreq(h)[:, None] * h / sy
    fx = np.fft.rfftfreq(w)[None, :] * w / sx
    r = np.sqrt(fx**2 + fy**2)
    out = np.fft.irfft2(f * np.exp(-(r**2)) * (r + 0.02) ** (power - 1), s=(h, w))
    out -= out.mean()
    return out / (np.abs(out).max() + 1e-9)


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def normal_from(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(height)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def image(name, rgb, data=False):
    h, w = rgb.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False, is_data=data)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    im.pixels.foreach_set(px.ravel())
    im.update()
    im.pack()
    return im


def wood():
    """ไม้เนื้อแข็งทาน้ำมัน ลายวิ่งตามยาว 60 cm กว้าง 30 cm"""
    h, w = 1024, 2048
    v = np.linspace(0, 1, h, endpoint=False)[:, None]
    warp = noise(h, w, 1.1, 3) * 1.7 + noise(h, w, 4, 14) * 0.3
    ring = v * 15 + warp
    band = 0.5 + 0.5 * np.sin(2 * math.pi * ring)
    late = np.clip(1 - np.abs((ring % 1) - 0.78) * 5, 0, 1) ** 1.5
    fiber = noise(h, w, 10, 420)
    pores = np.clip(noise(h, w, 34, 380) * 3.2 - 1.05, 0, 1)
    tone = noise(h, w, 2, 5) * 0.5
    c = mix((0.27, 0.130, 0.056), (0.41, 0.220, 0.102), band * 0.6 + 0.3 + tone * 0.5)
    c = mix(c, (0.205, 0.092, 0.040), late * 0.55)
    c = mix(c, (0.125, 0.055, 0.026), pores * 0.75)
    c *= (1 + fiber * 0.16)[..., None]
    height = fiber * 0.35 - pores * 0.9 - late * 0.12
    rough = np.clip(0.43 + pores * 0.25 - late * 0.07 + fiber * 0.05, 0.05, 1)
    return c, rough, normal_from(height, 1.1)


def powder(h=512, w=1024):
    """เหล็กพ่นสีผง ผิวส้มละเอียด"""
    grain = noise(h, w, 420, 210) * 0.8 + noise(h, w, 90, 45) * 0.2
    c = np.ones((h, w, 3)) * np.array((0.028, 0.029, 0.032)) * (1 + grain * 0.12)[..., None]
    return c, np.clip(0.50 + grain * 0.10, 0, 1), normal_from(grain, 0.12)


def pegboard():
    """แผ่นหลังเหล็กเจาะรู ระยะ 2.5 cm เท่ากันทั้งสองทาง ผืน 60 x 25 cm"""
    h, w = 1024, 2456 // 8 * 8
    c, rough, _ = powder(h, w)
    y, x = np.mgrid[0:h, 0:w]
    cx, cy = w / 24, h / 10
    r = np.hypot((x % cx) - cx / 2, (y % cy) - cy / 2) / cx
    hole = np.clip((0.135 - r) * 60, 0, 1)
    rim = np.clip(1 - np.abs(r - 0.155) * 55, 0, 1)
    c = mix(c, (0.002, 0.002, 0.002), hole)
    c = mix(c, (0.075, 0.076, 0.082), rim * 0.55)
    return c, np.clip(rough + hole * 0.4, 0, 1), normal_from(-np.clip((0.165 - r) * 22, 0, 1), 3)


def satin():
    """ผิวเรียบกึ่งด้านของชั้นตามธีม สีจริงมาจากธีมของโปรแกรม ลายนี้จึงเป็นสีขาวเกือบล้วน"""
    n = noise(256, 512, 120, 60)
    return np.ones((256, 512, 3)) * (0.93 + n * 0.012)[..., None], 0.46 + n * 0.05, None


# ---------- วัสดุ ----------
def material(name, color=(1, 1, 1), rough=0.5, metal=0.0, tex=None, alpha=1.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    if tex:
        col, ro, nor = tex
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = image(name + "-color", linear_to_srgb(col))
        nt.links.new(node.outputs["Color"], p.inputs["Base Color"])
        # glTF เก็บความด้านในช่องเขียว ความเป็นโลหะในช่องน้ำเงิน
        orm = np.stack([np.ones_like(ro), ro, np.full_like(ro, metal)], -1)
        rn = nt.nodes.new("ShaderNodeTexImage")
        rn.image = image(name + "-orm", orm, True)
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(rn.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], p.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], p.inputs["Metallic"])
        if nor is None:
            return m
        nn = nt.nodes.new("ShaderNodeTexImage")
        nn.image = image(name + "-normal", nor, True)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(nn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    return m


def linear_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


# ---------- ทรง ----------
def outline(x0, x1, z0, z1, r_left, r_right, seg=6):
    """เส้นรอบสี่เหลี่ยมมุมมน ทวนเข็มเมื่อมองจากหน้า (-y)"""
    pts = []
    corners = [(x1, z0, r_right, -90), (x1, z1, r_right, 0), (x0, z1, r_left, 90), (x0, z0, r_left, 180)]
    for cx, cz, r, start in corners:
        sx, sz = (1 if cx == x1 else -1), (1 if cz == z1 else -1)
        for i in range(seg + 1):
            a = math.radians(start + 90 * i / seg)
            pts.append((cx - sx * r + math.cos(a) * r, cz - sz * r + math.sin(a) * r))
    return pts


def add(bm, name, mat, bevel=0.0, seg=2, uv=None, origin=(0, 0, 0), smooth=True):
    """ทำก้อนให้เป็นชิ้นในฉาก ลบขอบคม ใส่ลาย"""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=seg, profile=0.6, affect="EDGES", clamp_overlap=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        for lp in f.loops:
            lp[layer].uv = (uv or box_uv)(lp.vert.co, n)
    me = bpy.data.meshes.new(name)
    for v in bm.verts:
        v.co.x -= origin[0]
        v.co.y -= origin[1]
        v.co.z -= origin[2]
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    ob.location = origin
    bpy.context.collection.objects.link(ob)
    if smooth:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(50))
        # ผิวแบนใหญ่ต้องแบนจริง ไม่ให้ขอบมนเล็ก ๆ ดึงเงาเป็นรูปสามเหลี่ยม
        w = ob.modifiers.new("flat", "WEIGHTED_NORMAL")
        w.weight, w.keep_sharp = 100, True
    return ob


def box_uv(co, n, scale=6.0):
    a = [abs(c) for c in n]
    if a[0] >= max(a[1], a[2]):
        return co.y / scale, co.z / scale
    if a[1] >= a[2]:
        return co.x / scale, co.z / scale
    return co.x / scale, co.y / scale


def cuboid(bm, x0, x1, y0, y1, z0, z1):
    vs = [bm.verts.new((x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        bm.faces.new([vs[i] for i in q])


def tube(bm, cx, cz, rings, seg=96):
    """ทรงกลมรอบแกน y จากรายการ (รัศมี, y) เรียงต่อกันเป็นวงปิด"""
    rows = []
    for r, y in rings:
        rows.append(
            [
                bm.verts.new((cx + math.cos(2 * math.pi * i / seg) * r, y, cz + math.sin(2 * math.pi * i / seg) * r))
                for i in range(seg)
            ]
        )
    for a, b in zip(rows, rows[1:] + rows[:1]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))


def quad(name, mat, corners):
    """แผ่นแบนรับรูปปก ลายเต็มใบ 0 ถึง 1 เริ่มซ้ายล่าง"""
    bm = bmesh.new()
    vs = [bm.verts.new(c) for c in corners]
    f = bm.faces.new(vs)
    layer = bm.loops.layers.uv.new("UVMap")
    for lp, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        lp[layer].uv = uv
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


# ---------- กล่องกับแผ่น ----------
def half_outline(left, inset):
    """ขอบของฝาครึ่งใบ ด้านเปิดมีรอยเว้าให้นิ้วงัดตรงกลาง"""
    i = inset
    pts = outline(left + i, W / 2 - i, -H / 2 + i, H / 2 - i, max(0.05, 0.06 - i), max(0.1, 0.42 - i))
    # จุดบนขอบขวาระหว่างมุมล่างกับมุมบน แทรกคลื่นเว้าเข้าไป 0.3 cm
    cut = 7
    notch = []
    for k in range(17):
        z = -1.5 + 3.0 * k / 16
        notch.append((W / 2 - i - 0.3 * (0.5 + 0.5 * math.cos(math.pi * z / 1.5)), z))
    return pts[:cut] + notch + pts[cut:]


def pane(bm, out, inn, y_face, y_floor, y_rim, y_low, left):
    """ฝาครึ่งใบ เหมือน shell แต่ผนังฝั่งบานพับเตี้ยกว่า ให้สันพับเข้ามาได้"""

    def row(pts, y, low=None):
        return [bm.verts.new((x, low if low is not None and x < left + 0.2 else y, z)) for x, z in pts]

    a, b, c, d = row(out, y_face), row(out, y_rim, y_low), row(inn, y_rim, y_low), row(inn, y_floor)
    bm.faces.new(a)
    bm.faces.new(d)
    n = len(out)
    for p, q in ((a, b), (b, c), (c, d)):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((p[i], p[j], q[j], q[i]))


def lip(bm, left, y0, y1, gaps):
    """ขอบกันฝุ่น แถบบางเรียงตามขอบบน ขวา ล่าง เว้นช่องให้เขี้ยวล็อก"""
    t = 0.075
    a, b = WALL + 0.02, WALL + 0.02 + t
    x1, z1 = W / 2, H / 2
    for s in (-1, 1):
        lo, hi = sorted((s * (z1 - a), s * (z1 - b)))
        cuboid(bm, left + 0.75, x1 - 0.55, y0, y1, lo, hi)
    marks = [-z1 + 0.6, *gaps, z1 - 0.6]
    for k in range(0, len(marks), 2):
        cuboid(bm, x1 - b, x1 - a, y0, y1, marks[k], marks[k + 1])


def wedge(bm, x0, x1, y0, y1, z0, z1, tip):
    """เขี้ยวล็อก แท่งที่ปลายมีตะขอเอียงยื่นออกไปทาง x"""
    prof = [(x0, y0), (x1, y0), (x1, y1 - 0.2), (x1 + tip, y1 - 0.14), (x1, y1), (x0, y1)]
    lo = [bm.verts.new((x, y, z0)) for x, y in prof]
    hi = [bm.verts.new((x, y, z1)) for x, y in prof]
    bm.faces.new(lo)
    bm.faces.new(hi)
    for i in range(len(prof)):
        j = (i + 1) % len(prof)
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))


def hang(child, parent):
    """ให้ชิ้นลูกขยับตามแม่โดยอยู่ที่เดิม"""
    bpy.context.view_layer.update()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()


LATCH = (4.6, 0.75)


def make_case():
    plastic = material("case-plastic", (0.040, 0.040, 0.044), 0.34, coat=0.3)
    paper = material("art", (0.8, 0.8, 0.8), 0.32, coat=0.9)
    clear = material("disc-clear", (0.82, 0.86, 0.9), 0.08, alpha=0.38)
    silver = material("disc-silver", (0.86, 0.87, 0.9), 0.16, metal=1.0)
    label = material("disc-label", (0.85, 0.85, 0.85), 0.36, coat=0.5)
    x0, x1, z0, z1, half = -W / 2, W / 2, -H / 2, H / 2, D / 2
    left = x0 + SPINE
    out, inn = half_outline(left, 0), half_outline(left, WALL)
    floor = half - 0.12
    lz, lw = LATCH

    # ฝาหลัง ขอบกันฝุ่นซ้อนเข้าไปในฝาหน้า เว้นช่องรับเขี้ยวสองจุด มีสันรับตะขอในช่อง
    bm = bmesh.new()
    pane(bm, out, inn, half, floor, 0.012, 0.3, left)
    tray = add(bm, "case-tray", plastic, bevel=0.03)
    bm = bmesh.new()
    lip(bm, left, -0.17, floor, [-lz - lw, -lz + lw, -1.75, 1.75, lz - lw, lz + lw])
    for s in (-1, 1):
        cuboid(bm, x1 - WALL - 0.09, x1 - WALL + 0.02, 0.05, 0.13, s * lz - lw + 0.1, s * lz + lw - 0.1)
        # ผนังสองข้างของช่องรับเขี้ยว
        for e in (-1, 1):
            z = s * lz + e * (lw + 0.06)
            cuboid(bm, x1 - WALL - 0.55, x1 - WALL, 0.0, floor, z - 0.05, z + 0.05)
    add(bm, "case-lip", plastic, bevel=0.012, seg=1)

    # ที่ยึดแผ่น วงรอง และครีบมุม
    bm = bmesh.new()
    cx = 0.12
    tube(bm, cx, 0, [(6.18, floor), (6.18, floor - 0.2), (6.36, floor - 0.2), (6.42, floor)])
    tube(bm, cx, 0, [(0.95, floor), (0.95, floor - 0.2), (1.75, floor - 0.2), (1.85, floor)])
    for sx in (-1, 1):
        for sz in (-1, 1):
            cuboid(bm, sx * 5.0 - 0.9, sx * 5.0 + 0.9, floor - 0.16, floor, sz * 7.9 - 0.08, sz * 7.9 + 0.08)
    add(bm, "case-hub", plastic, bevel=0.03)
    # ฟันแปดซี่ที่หนีบรูแผ่น แยกชิ้น หุบเข้าหากันตอนดึงแผ่นออก
    bm = bmesh.new()
    for i in range(8):
        a = 2 * math.pi * i / 8
        part = bmesh.new()
        cuboid(part, 0.3, 0.71, floor - 0.44, floor, -0.2, 0.2)
        cuboid(part, 0.62, 0.79, floor - 0.44, floor - 0.35, -0.17, 0.17)
        for v in part.verts:
            x, z = v.co.x, v.co.z
            v.co.x = cx + x * math.cos(a) - z * math.sin(a)
            v.co.z = x * math.sin(a) + z * math.cos(a)
        tmp = bpy.data.meshes.new("tmp")
        part.to_mesh(tmp)
        part.free()
        bm.from_mesh(tmp)
        bpy.data.meshes.remove(tmp)
    add(bm, "case-teeth", plastic, bevel=0.03, origin=(cx, floor, 0))

    # สัน พับได้สองรอย รอยหลังติดฝาหลัง รอยหน้าติดฝาหน้า เนื้อพลาสติกตรงรอยพับบางกว่าที่อื่น
    back_fold, front_fold = (x0 + 0.05, half - 0.04, 0), (x0 + 0.05, -half + 0.04, 0)
    bm = bmesh.new()
    cuboid(bm, x0, x0 + 0.1, -half + 0.11, half - 0.11, z0 + 0.02, z1 - 0.02)
    # แผ่นบางที่พับ เว้นเป็นช่วงแบบบานพับจริง
    for s in (-1, 1):
        lo, hi = sorted((s * (half - 0.13), s * (half + 0.005)))
        for z in range(-4, 5):
            cuboid(bm, x0 + 0.012, x0 + 0.05, lo, hi, z * 2.08 - 0.93, z * 2.08 + 0.93)
    # สันนูนด้านในสองเส้น กับสลักขวางที่ล็อกสันให้ตั้งฉากตอนปิด
    for s in (-1, 1):
        cuboid(bm, x0 + 0.1, x0 + 0.16, s * 0.4 - 0.025, s * 0.4 + 0.025, z0 + 0.7, z1 - 0.7)
    for z in (-7.6, -2.6, 2.6, 7.6):
        cuboid(bm, x0 + 0.1, x0 + 0.24, -0.33, 0.33, z - 0.35, z - 0.27)
        cuboid(bm, x0 + 0.1, x0 + 0.24, -0.33, 0.33, z + 0.27, z + 0.35)
    spine = add(bm, "case-spine", plastic, bevel=0.016, seg=1, origin=back_fold)

    # ฝาหน้า เขี้ยวล็อกสองจุด แถบหนีบใบแทรกสองจุด
    bm = bmesh.new()
    pane(bm, out, inn, -half, -half + 0.12, -0.012, -0.3, left)
    for s in (-1, 1):
        cuboid(bm, 2.2, 4.6, -half + 0.12, -half + 0.34, s * 6.6 - 0.09, s * 6.6 + 0.09)
        cuboid(bm, 2.2, 2.36, -half + 0.12, -half + 0.3, s * 6.6 - s * 0.9 - 0.09, s * 6.6 + 0.09)
        wedge(bm, x1 - WALL - 0.36, x1 - WALL - 0.2, -half + 0.1, 0.26, s * lz - lw + 0.16, s * lz + lw - 0.16, 0.1)
    lid = add(bm, "case-lid", plastic, bevel=0.022, origin=front_fold)

    # รูปปกสามด้าน ลอยเหนือพลาสติกบาง ๆ
    e, zh = 0.006, ART_H / 2
    ax = x0 + 0.02
    front = quad("art-front", paper, [(ax, -half - e, -zh), (ax + ART_W, -half - e, -zh), (ax + ART_W, -half - e, zh), (ax, -half - e, zh)])
    quad("art-back", paper, [(ax + ART_W, half + e, -zh), (ax, half + e, -zh), (ax, half + e, zh), (ax + ART_W, half + e, zh)])
    side = quad("art-spine", paper, [(x0 - e, half, -zh), (x0 - e, -half, -zh), (x0 - e, -half, zh), (x0 - e, half, zh)])
    hang(front, lid)
    hang(side, spine)
    hang(lid, spine)
    hang(spine, tray)

    # แผ่น 120 mm รู 15 mm
    y = floor - 0.27
    disc = bpy.data.objects.new("disc", None)
    disc.location = (cx, y, 0)
    bpy.context.collection.objects.link(disc)
    t = 0.06
    bits = [
        add(ring_mesh([(0.75, t), (0.75, -t), (1.7, -t), (1.7, t)]), "disc-core", clear, uv=disc_uv),
        add(ring_mesh([(1.7, t * 0.98), (1.7, -t * 0.98), (5.98, -t * 0.98), (6.0, 0), (5.98, t * 0.98)]), "disc-body", silver, uv=disc_uv),
        add(annulus(1.95, 5.8, -t - 0.004), "disc-label", label, uv=disc_uv),
    ]
    for ob in bits:
        ob.parent = disc


def ring_mesh(rings):
    bm = bmesh.new()
    tube(bm, 0, 0, rings, 128)
    return bm


def annulus(r0, r1, y, seg=128):
    """วงแหวนแบนหันหน้าไป -y"""
    bm = bmesh.new()
    a = [bm.verts.new((math.cos(2 * math.pi * i / seg) * r0, y, math.sin(2 * math.pi * i / seg) * r0)) for i in range(seg)]
    b = [bm.verts.new((math.cos(2 * math.pi * i / seg) * r1, y, math.sin(2 * math.pi * i / seg) * r1)) for i in range(seg)]
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((a[i], b[i], b[j], a[j]))
    return bm


def disc_uv(co, _n):
    return co.x / 12 + 0.5, co.z / 12 + 0.5


# ---------- ชั้น ----------
def profile(name, mat, pts, uv, bevel=0.0):
    """ลากหน้าตัด (y, z) ไปตามยาวหนึ่งท่อน ไม่มีฝาหัวท้าย ต่อกับท่อนถัดไปสนิท"""
    bm = bmesh.new()
    a = [bm.verts.new((0, y, z)) for y, z in pts]
    b = [bm.verts.new((MODULE, y, z)) for y, z in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], b[i], b[j], a[j]))
    # หันผิวออกเอง ทรงเปิดหัวท้าย ตัวคิดทิศของ Blender เดาผิดได้
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    if area < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update()
    if bevel:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=3, profile=0.6, affect="EDGES", clamp_overlap=True)
    layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            lp[layer].uv = uv(lp.vert.co, f.normal)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(38))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def along(v_size, shift=0.0):
    """ลายวิ่งตามยาวของชั้น หนึ่งท่อนพอดีหนึ่งผืน"""

    def uv(co, n):
        side = co.z if abs(n.y) > abs(n.z) else co.y
        return co.x / MODULE, side / v_size + shift

    return uv


def upright_uv(co, n):
    """เสาข้าง ลายวิ่งตามสูง"""
    side = co.y if abs(n.x) > abs(n.y) else co.x
    return co.z / MODULE, side / 30 + 0.37


FRONT, BACK = -9.0, 7.4
ROW = 24.0


def upright(name, mat, x0, x1, uv, y0=FRONT, bevel=0.12):
    bm = bmesh.new()
    cuboid(bm, x0, x1, y0, BACK, -2.8, ROW - 2.8)
    add(bm, name, mat, bevel=bevel, seg=3, uv=uv)


def back_uv(co, _n):
    return co.x / MODULE, co.z / 25


def make_shelves():
    oak = material("wood", tex=wood())
    cream = material("wood-rail", (0.80, 0.70, 0.52), 0.42, coat=0.25)
    sheet = material("plain", tex=satin())
    steel = material("steel", metal=0.35, tex=powder())
    peg = material("steel-back", metal=0.35, tex=pegboard())
    chrome = material("steel-rail", (0.62, 0.63, 0.66), 0.26, metal=1.0)

    # ไม้ร้านเช่า แผ่นหนา 2.8 ขอบหน้ามน มีรางป้ายราคาสีครีมแคบ ๆ เห็นเนื้อไม้เหนือและใต้ราง
    profile("wood-board", oak, [(FRONT, -2.8), (BACK, -2.8), (BACK, 0), (FRONT, 0)], along(30), bevel=0.28)
    profile("wood-back", oak, [(BACK - 0.4, 0), (BACK, 0), (BACK, ROW - 2.8), (BACK - 0.4, ROW - 2.8)], along(30, 0.43))
    profile(
        "wood-rail",
        cream,
        [(FRONT - 0.3, -2.1), (FRONT + 0.05, -2.1), (FRONT + 0.05, -0.8), (FRONT - 0.2, -0.8)],
        along(6),
        bevel=0.05,
    )
    upright("wood-end", oak, -2.0, 0, upright_uv, bevel=0.22)

    # เรียบตามธีม แผ่นบาง ขอบมนเต็ม
    profile("plain-board", sheet, [(FRONT, -1.2), (BACK, -1.2), (BACK, 0), (FRONT, 0)], along(30), bevel=0.42)
    profile("plain-back", sheet, [(BACK - 0.3, 0), (BACK, 0), (BACK, ROW - 1.2), (BACK - 0.3, ROW - 1.2)], back_uv)
    upright("plain-end", sheet, -1.2, 0, upright_uv, bevel=0.4)

    # เหล็กดำ แผ่นพับขอบหน้าลง แผ่นหลังเจาะรู รางโครเมียม
    lip = [(FRONT, -2.6), (FRONT + 0.14, -2.6), (FRONT + 0.14, -0.14), (BACK, -0.14), (BACK, 0), (FRONT, 0)]
    profile("steel-board", steel, lip, along(30), bevel=0.05)
    profile("steel-back", peg, [(BACK - 0.14, 0), (BACK, 0), (BACK, ROW - 0.14), (BACK - 0.14, ROW - 0.14)], back_uv)
    profile("steel-rail", chrome, [(FRONT - 0.16, -2.5), (FRONT - 0.01, -2.5), (FRONT - 0.01, -2.22), (FRONT - 0.16, -2.22)], along(6), bevel=0.05)
    upright("steel-end", steel, -2.4, 0, upright_uv, bevel=0.06)

    # ป้ายคั่นค่าย แผ่นพลาสติกตั้งสูงกว่ากล่อง สีจากธีม ป้ายชื่อค่ายเป็นแผ่นแบนที่โปรแกรมวาดเอง
    tab = material("divider", (0.90, 0.88, 0.84), 0.45, coat=0.3)
    bm = bmesh.new()
    cuboid(bm, -0.16, 0.16, -8.3, 6.8, 0, 20.4)
    add(bm, "divider", tab, bevel=0.05)


def export(name):
    bpy.ops.object.select_all(action="SELECT")
    path = os.path.join(OUT, name)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_image_format="WEBP",
        export_image_quality=86,
        export_animations=False,
        export_yup=True,
        export_apply=True,
    )
    for o in bpy.context.collection.objects:
        if o.type == "MESH":
            print("PART", name, o.name, len(o.data.polygons), [round(d, 2) for d in o.dimensions])
    print("SIZE", name, os.path.getsize(path))


def empty():
    bpy.ops.wm.read_factory_settings(use_empty=True)


os.makedirs(OUT, exist_ok=True)
empty()
make_case()
export("case.glb")
empty()
make_shelves()
export("shelf.glb")
