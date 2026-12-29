/* ชั้นวางกล่องสันออก สามหน้าตา ไม้ร้านเช่า เรียบตามธีม เหล็กดำ (BUGS ข้อ 1382)
   กล่องทุกใบวาดในคำสั่งเดียว สันทุกอันอยู่ในรูปใหญ่แผ่นเดียว จำนวนกล่องจึงแทบไม่มีผลกับความเร็ว */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Layout, Sign } from "./dvdLayout";
import { addLights, makeView, type View } from "./dvdLight";
import { CASE, loadModel, part, SHELF } from "./dvdModel";

export type ShelfLook = "wood" | "plain" | "steel";
/** สีที่ชั้นแบบเรียบกับป้ายค่ายใช้ */
export type ShelfTone = { board: string; divider: string; paper: string; ink: string; font: string };
export type ShelfFilm = { spine: CanvasImageSource; fill: string };

/** ช่องหนึ่งสันในรูปใหญ่ สัดส่วนเดียวกับสันจริง 1.4 x 18.3 cm */
export const CELL = { w: 72, h: 940 } as const;
const SHEET = 4096;
const PER_ROW = Math.floor(SHEET / CELL.w);
/** รูปใหญ่หนึ่งแผ่นจุได้กี่สัน */
export const SHEET_MAX = PER_ROW * Math.floor(SHEET / CELL.h);

/** กล่องยื่นออกมาถึงไหน ชั้นเหลือขอบหน้าไว้ให้ป้าย */
const CASE_Z = 1.2;
/** เสาข้างของแต่ละแบบหนาเท่านี้ */
const POST: Record<ShelfLook, number> = { wood: 2, plain: 1.2, steel: 2.4 };

/** รวมชิ้นพลาสติกของกล่องปิดเป็นก้อนเดียว สันหันเข้าหากล้อง ฐานอยู่ที่ 0 */
function closedCase(root: THREE.Object3D, names: string[]): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const list = names.map((n) => {
    const m = part(root, n),
      g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    return g;
  });
  const g = mergeGeometries(list);
  list.forEach((x) => x.dispose());
  return g.rotateY(Math.PI / 2).translate(0, CASE.h / 2, 0);
}

/** วาดสันทุกอันลงรูปใหญ่ */
function spineSheet(films: ShelfFilm[]): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  const rows = Math.ceil(films.length / PER_ROW);
  cv.width = Math.min(films.length, PER_ROW) * CELL.w;
  cv.height = rows * CELL.h;
  const c = cv.getContext("2d");
  films.forEach((f, i) =>
    c?.drawImage(f.spine, (i % PER_ROW) * CELL.w, Math.floor(i / PER_ROW) * CELL.h, CELL.w, CELL.h),
  );
  const t = new THREE.CanvasTexture(cv);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** ให้แต่ละกล่องอ่านสันจากช่องของตัวเองในรูปใหญ่ */
function readCell(m: THREE.Material) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 cell;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = uv * cell.zw + cell.xy;");
  };
}

/** ชื่อสองบรรทัด แบ่งตรงเว้นวรรคที่ใกล้กลางที่สุด · คำเดียวคืนคำเดิม */
export function twoLines(name: string): string[] {
  const words = name.split(" ");
  let best = [name],
    size = Infinity;
  for (let k = 1; k < words.length; k++) {
    const pair = [words.slice(0, k).join(" "), words.slice(k).join(" ")],
      long = Math.max(...pair.map((t) => t.length));
    if (long < size) [best, size] = [pair, long];
  }
  return best;
}

/** ป้ายชื่อค่ายที่ขอบชั้น ชื่อกับจำนวนเรื่อง ไม่โดนแสงเงา อ่านชัดเท่ากันทุกแบบ
    ที่แคบ เอาจำนวนออก ชื่อเป็นตัวเล็กสองบรรทัด แล้วบีบให้พอดี ชื่อครบเสมอและไม่ทับป้ายถัดไป */
function signFace(s: Sign, tone: ShelfTone): THREE.Mesh {
  const H = 1.9,
    K = 48,
    PAD = K * 0.32,
    cv = document.createElement("canvas"),
    c = cv.getContext("2d");
  if (!c) throw new Error("เปิดผืนวาดป้ายค่ายไม่ได้");
  const bold = (size: number) => `600 ${K * size}px ${tone.font}`,
    small = `400 ${K * 0.92}px ${tone.font}`,
    count = `  ${s.count}`,
    room = (s.width - 0.15) * K - PAD * 2,
    wide = (font: string, text: string) => ((c.font = font), c.measureText(text).width);
  const long = wide(bold(1.12), s.label),
    extra = wide(small, count),
    full = long + extra <= room,
    // ชื่อเต็มขนาดพออยู่ได้ (บีบไม่เกินหนึ่งในสิบ) ไม่ต้องลดเป็นสองบรรทัด
    lines = full || long * 0.9 <= room ? [s.label] : twoLines(s.label),
    font = bold(lines.length > 1 ? 0.8 : 1.12),
    need = full ? long + extra : Math.max(...lines.map((l) => wide(font, l))),
    fit = Math.min(1, room / need);
  cv.width = Math.round(Math.min(room, need) + PAD * 2);
  cv.height = Math.round(H * K);
  c.fillStyle = tone.paper;
  c.fillRect(0, 0, cv.width, cv.height);
  c.textBaseline = "middle";
  c.fillStyle = tone.ink;
  c.font = font;
  c.setTransform(fit, 0, 0, 1, PAD, cv.height / 2 + 2);
  lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * K * 0.86));
  if (full) {
    c.globalAlpha = 0.7;
    c.font = small;
    c.fillText(count, long, 0);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const w = cv.width / K,
    m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  m.position.x = w / 2;
  return m;
}

export type Shelf = { view: View; pick(e: { clientX: number; clientY: number }): number | null; dispose(): void };

/** วาดชั้นเต็มกล่อง el · width ความยาวชั้นเป็นเซนติเมตร กล่อง el ต้องสูงตามสัดส่วนจาก shelfHeight */
export async function makeShelf(
  el: HTMLElement,
  look: ShelfLook,
  films: ShelfFilm[],
  lay: Layout,
  width: number,
  tone: ShelfTone,
): Promise<Shelf> {
  if (films.length > SHEET_MAX) throw new Error(`สันเกิน ${SHEET_MAX} อันต่อรูปใหญ่หนึ่งแผ่น`);
  const [cases, kit] = await Promise.all([loadModel("case"), loadModel("shelf")]);
  const tall = shelfHeight(lay.rows),
    trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const view = makeView(el, 15, ({ camera }) => {
    // ระนาบหน้ากล่องพอดีกรอบ ชั้นจึงเท่ากันทุกความกว้างหน้าต่าง
    const half = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, 5, tall / 2 / half + SHELF.front);
    camera.lookAt(0, 0, 0);
  });
  const { scene } = view;
  const world = new THREE.Group();
  world.position.set(-width / 2, tall / 2 - SHELF.row + 2.8, 0);
  scene.add(world);

  /* ---------- ชั้น ---------- */
  const pieces = kit.children.filter((o) => o.name.startsWith(look + "-"));
  const tint = (m: THREE.Mesh) => {
    if (look !== "plain") return m.material;
    const c = keep((m.material as THREE.MeshStandardMaterial).clone());
    c.color.set(tone.board);
    return c;
  };
  // ชั้นยาวเท่าไหร่ก็จบที่เสาพอดี ยืดท่อนนิดหน่อยแทนการตัด ลายต่อกันสนิทเหมือนเดิม
  const parts = Math.max(1, Math.round(width / SHELF.module)),
    stretch = width / parts / SHELF.module;
  const put = (src: THREE.Object3D, x: number, y: number, sx = 1) => {
    const m = src.clone() as THREE.Mesh;
    m.material = tint(m);
    m.position.set(x, y, 0);
    m.scale.x = sx;
    m.castShadow = m.receiveShadow = true;
    world.add(m);
  };
  for (let r = -1; r < lay.rows; r++)
    for (const p of pieces) {
      const y = -r * SHELF.row;
      if (p.name.endsWith("-end")) {
        put(p, 0, y);
        put(p, width + POST[look], y);
      } else for (let k = 0; k < parts; k++) put(p, (k * width) / parts, y, stretch);
    }

  /* ---------- กล่อง ---------- */
  const n = lay.slots.length,
    sheet = keep(spineSheet(films)),
    img = sheet.image as HTMLCanvasElement;
  const plastic = part(cases, "case-tray").material as THREE.Material,
    spineMat = keep(new THREE.MeshPhysicalMaterial({ map: sheet, roughness: 0.55, specularIntensity: 0.3 })),
    sideMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.4 }));
  readCell(spineMat);
  const spineGeo = keep(closedCase(cases, ["art-spine"]));
  const cell = new Float32Array(n * 4);
  const make = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const inst = keep(new THREE.InstancedMesh(g, m, n));
    inst.castShadow = inst.receiveShadow = true;
    world.add(inst);
    return inst;
  };
  const shells = make(keep(closedCase(cases, ["case-tray", "case-lid", "case-spine"])), plastic),
    sides = make(keep(closedCase(cases, ["art-front", "art-back"])), sideMat),
    spines = make(spineGeo, spineMat);
  const at = new THREE.Matrix4(),
    paint = new THREE.Color();
  lay.slots.forEach((s, i) => {
    at.makeTranslation(s.x, -s.row * SHELF.row, CASE_Z);
    for (const m of [shells, sides, spines]) m.setMatrixAt(i, at);
    sides.setColorAt(i, paint.set(films[s.index]?.fill ?? "#222"));
    const u = s.index % PER_ROW,
      v = Math.floor(s.index / PER_ROW);
    cell.set([(u * CELL.w) / img.width, (v * CELL.h) / img.height, CELL.w / img.width, CELL.h / img.height], i * 4);
  });
  spineGeo.setAttribute("cell", new THREE.InstancedBufferAttribute(cell, 4));

  /* ---------- ป้ายคั่น ---------- */
  const plate = part(kit, "divider"),
    plateMat = keep((plate.material as THREE.MeshStandardMaterial).clone());
  plateMat.color.set(tone.divider);
  // ป้ายชื่ออยู่ต่ำกว่าผิวชั้น ไม่บังก้นกล่อง
  const drop = { wood: -1.42, plain: -1.05, steel: -1.3 }[look];
  for (const s of lay.signs) {
    const p = plate.clone();
    p.material = plateMat;
    p.position.set(s.x + 0.24, -s.row * SHELF.row, 0);
    p.castShadow = true;
    world.add(p);
    const face = signFace(s, tone);
    const mat = face.material as THREE.MeshBasicMaterial;
    keep(face.geometry);
    keep(mat);
    if (mat.map) keep(mat.map);
    face.position.x += s.x + 0.08;
    face.position.y = -s.row * SHELF.row + drop;
    face.position.z = SHELF.front + 0.34;
    world.add(face);
  }

  const key = addLights(scene, Math.max(width, tall) * 0.62, look === "steel" ? 1.15 : 1);
  key.shadow.mapSize.set(4096, 4096);
  // ชั้นนิ่ง เงาคิดครั้งเดียว
  view.renderer.shadowMap.autoUpdate = false;
  view.renderer.shadowMap.needsUpdate = true;
  view.draw();

  const ray = new THREE.Raycaster(),
    xy = new THREE.Vector2();
  return {
    view,
    pick(e) {
      const r = view.renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(
        xy.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
        view.camera,
      );
      const id = ray.intersectObject(spines)[0]?.instanceId;
      return id === undefined ? null : (lay.slots[id]?.index ?? null);
    },
    dispose() {
      trash.forEach((x) => x.dispose());
      view.dispose();
    },
  };
}

/** ความสูงของชั้นทั้งหมดเป็นเซนติเมตร รวมแผ่นบนกับแผ่นล่าง */
export const shelfHeight = (rows: number) => rows * SHELF.row + 2.8;
