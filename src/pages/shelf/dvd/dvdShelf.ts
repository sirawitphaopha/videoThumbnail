/* ชั้นวางกล่องสันออก เลื่อนขึ้นลงได้ สามหน้าตา ไม้ร้านเช่า เรียบตามธีม เหล็กดำ (BUGS ข้อ 1382 · 1385)
   กล่องทุกใบวาดในคำสั่งเดียว สันทุกอันอยู่ในรูปใหญ่แผ่นเดียว มีเฉพาะแถวที่เห็นกับแถวใกล้จอ จำนวนเรื่องในคลังจึงแทบไม่มีผลกับความเร็ว
   แกน x เริ่มที่กล่องแรก แกน y ลงล่างติดลบ 0 คือผิวบนสุดของชั้น หน่วยเซนติเมตร */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { plastic, tintPlastic } from "./caseColors";
import type { Layout, Slot } from "./dvdLayout";
import { addLights, makeView, type View } from "./dvdLight";
import { CASE, loadModel, part, SHELF } from "./dvdModel";
import type { SpineSheet } from "./dvdSheet";
import { signFace, type ShelfTone } from "./dvdSign";

export type { ShelfTone };
export type ShelfLook = "wood" | "plain" | "steel";
/** ป้ายกับแผ่นคั่นของชั้นไม้ร้านเช่า */
export const RENTAL: Omit<ShelfTone, "font"> = {
  board: "#fff",
  divider: "#b5322f",
  paper: "#fbf3dc",
  ink: "#3a2318",
};
/** กล่องหนึ่งใบบนชั้น · cell ช่องในรูปใหญ่ · fill สีด้านข้าง · gone หาไฟล์ไม่เจอ สันจางลง */
export type ShelfBox = { cell: number; fill: string; gone?: boolean };

/** กล่องยื่นออกมาถึงไหน ชั้นเหลือขอบหน้าไว้ให้ป้าย */
const CASE_Z = 1.2;
/** ระนาบของสัน จุดบนจอกับเซนติเมตรตรงกันพอดีที่ระนาบนี้ */
const FACE_Z = CASE_Z + CASE.w / 2;
const FOV = 15;
/** แผ่นชั้นหนาเท่านี้ */
const BOARD = 2.8;
/** เสาข้างของแต่ละแบบหนาเท่านี้ */
const POST: Record<ShelfLook, number> = { wood: 2, plain: 1.2, steel: 2.4 };
/** เผื่อขอบซ้ายขวา เสาอยู่หน้ากว่าสัน บนจอจึงกว้างกว่าขนาดจริงนิดหนึ่ง */
const EDGE = 0.7;

/** ความสูงของชั้นทั้งหมดเป็นเซนติเมตร รวมแผ่นบนกับแผ่นล่าง */
export const shelfHeight = (rows: number) => rows * SHELF.row + BOARD;
/** ความยาวที่วางกล่องได้ของชั้นที่กว้างเท่านี้ หักเสาสองข้าง */
export const roomOf = (wide: number, look: ShelfLook) => Math.max(1, wide - 2 * (POST[look] + EDGE));
/** ผิวแผ่นชั้นของแถวนี้ แถวลบหนึ่งคือแผ่นบนสุด */
export const floorOf = (row: number) => -(row + 1) * SHELF.row;

/** ชิ้นของกล่องปิดหันสันเข้าหากล้อง ฐานอยู่ที่ 0 */
function sideOn(root: THREE.Object3D, names: string[]): THREE.BufferGeometry {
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

/** ให้แต่ละกล่องอ่านสันจากช่องของตัวเองในรูปใหญ่ · fade ผสมสันกับสีเทาอุ่นของเรื่องที่หาไฟล์ไม่เจอ */
function readCell(m: THREE.Material) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 cell;\nattribute float fade;\nvarying float vFade;",
      )
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = uv * cell.zw + cell.xy;\nvFade = fade;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vFade;")
      .replace(
        "#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.44, 0.41), vFade);",
      );
  };
}

export type Shelf = {
  view: View;
  /** กลุ่มที่กล่องซึ่งดึงออกมาไปอยู่ ใช้แกนเดียวกับชั้น */
  world: THREE.Group;
  /** วางกล่องชุดใหม่ · width ความยาวที่วางกล่องได้ ppc จุดบนจอต่อเซนติเมตร */
  lay(boxes: ShelfBox[], lay: Layout, width: number, ppc: number): void;
  /** ขอบบนของจออยู่ห่างจากผิวบนสุดของชั้นกี่จุด */
  scroll(top: number): void;
  /** กล่องที่ถูกหยิบออกไป ช่องนั้นว่าง */
  take(slots: ReadonlySet<number>): void;
  /** กลางกล่องที่เสียบอยู่ในช่องนี้ */
  spot(slot: number, to: THREE.Vector3): THREE.Vector3;
  /** เปลี่ยนสีพลาสติกของทุกกล่อง รหัสใน caseColors.ts */
  tint(id: string): void;
  /** ของบนชั้นขยับ คิดเงาใหม่ในเฟรมถัดไป */
  shade(): void;
  dispose(): void;
};

/** วาดชั้นในกล่อง el ซึ่งสูงเท่าช่องที่เห็น ไม่ใช่เท่าทั้งชั้น */
export async function makeShelf(el: HTMLElement, look: ShelfLook, sheet: SpineSheet, tone: ShelfTone): Promise<Shelf> {
  const [cases, kit] = await Promise.all([loadModel("case"), loadModel("shelf")]);
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  let boxes: ShelfBox[] = [],
    lay: Layout = { slots: [], signs: [], rows: 0 },
    width = 1,
    ppc = 10,
    top = 0,
    first = 0,
    count = 0,
    taken: ReadonlySet<number> = new Set();
  const view = makeView(el, FOV, () => fit());
  const { scene, camera, renderer } = view;
  const world = new THREE.Group();
  scene.add(world);
  const light = addLights(scene, 100, look === "steel" ? 1.15 : 1);
  // ชั้นนิ่ง เงาคิดเฉพาะตอนมีของขยับหรือเลื่อนข้ามแถว
  renderer.shadowMap.autoUpdate = false;
  const shade = () => {
    renderer.shadowMap.needsUpdate = true;
    view.draw();
  };

  /* ---------- แผ่นชั้น ---------- */
  const pieces = kit.children.filter((o) => o.name.startsWith(look + "-")) as THREE.Mesh[];
  const paint = new Map(
    pieces.map((p) => {
      if (look !== "plain") return [p, p.material] as const;
      const c = keep((p.material as THREE.MeshStandardMaterial).clone());
      c.color.set(tone.board);
      return [p, c] as const;
    }),
  );
  /** แผ่นชั้นของแต่ละแถวเหมือนกันหมด ทำเท่าที่จอเห็น เลื่อนแล้วย้ายที่ */
  let boards: THREE.Group[] = [];
  function buildBoards() {
    boards.forEach((g) => g.removeFromParent());
    // ชั้นยาวเท่าไหร่ก็จบที่เสาพอดี ยืดท่อนนิดหน่อยแทนการตัด ลายต่อกันสนิทเหมือนเดิม
    const parts = Math.max(1, Math.round(width / SHELF.module)),
      stretch = width / parts / SHELF.module;
    boards = Array.from({ length: count + 1 }, () => {
      const g = new THREE.Group();
      const put = (src: THREE.Mesh, x: number, sx = 1) => {
        const m = new THREE.Mesh(src.geometry, paint.get(src));
        m.position.x = x;
        m.scale.x = sx;
        m.castShadow = m.receiveShadow = true;
        g.add(m);
      };
      for (const p of pieces)
        if (p.name.endsWith("-end")) [0, width + POST[look]].forEach((x) => put(p, x));
        else for (let k = 0; k < parts; k++) put(p, (k * width) / parts, stretch);
      world.add(g);
      return g;
    });
  }

  /* ---------- กล่อง ---------- */
  // ตัวกล่องบนชั้นเห็นแค่ขอบ ใช้ทรงง่ายแทนโมเดลเต็ม กล่องละสามร้อยสามเหลี่ยมแทนสี่พัน
  const shellGeo = keep(
      new RoundedBoxGeometry(CASE.d - 0.02, CASE.h, CASE.w - 0.04, 2, 0.1).translate(0, CASE.h / 2, 0),
    ),
    sideGeo = keep(sideOn(cases, ["art-front", "art-back"])),
    spineGeo = keep(sideOn(cases, ["art-spine"]));
  const shellMat = keep(plastic("black", true)),
    spineMat = keep(new THREE.MeshPhysicalMaterial({ map: sheet.texture, roughness: 0.55, specularIntensity: 0.3 })),
    sideMat = keep(new THREE.MeshStandardMaterial({ roughness: 0.4 }));
  readCell(spineMat);
  let shells: THREE.InstancedMesh[] = [],
    size = 0;
  const cell = () => spineGeo.getAttribute("cell") as THREE.InstancedBufferAttribute,
    fade = () => spineGeo.getAttribute("fade") as THREE.InstancedBufferAttribute;
  /** จองที่ให้กล่องที่เห็นพร้อมกันได้มากสุด */
  function reserve(n: number) {
    if (n <= size) return;
    size = Math.ceil(n * 1.25);
    shells.forEach((m) => {
      m.removeFromParent();
      m.dispose();
    });
    spineGeo.setAttribute("cell", new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4));
    spineGeo.setAttribute("fade", new THREE.InstancedBufferAttribute(new Float32Array(size), 1));
    shells = (
      [
        [shellGeo, shellMat],
        [sideGeo, sideMat],
        [spineGeo, spineMat],
      ] as const
    ).map(([g, m]) => {
      const inst = new THREE.InstancedMesh(g, m, size);
      inst.castShadow = inst.receiveShadow = true;
      // กล่องย้ายที่ตลอดเวลาเลื่อน ตัวตัดของนอกจอคิดจากที่เดิมแล้วหายทั้งชุด
      inst.frustumCulled = false;
      world.add(inst);
      return inst;
    });
  }
  /** ช่องแรกของแต่ละแถว ตัวสุดท้ายคือจำนวนช่องทั้งหมด */
  let starts: number[] = [];
  const at = new THREE.Matrix4(),
    ink = new THREE.Color();
  const place = (s: Slot) => at.makeTranslation(s.x, floorOf(s.row), CASE_Z);
  function fill() {
    const from = starts[Math.max(0, first)] ?? 0,
      to = starts[Math.min(lay.rows, first + count)] ?? lay.slots.length;
    reserve(to - from);
    for (let i = from; i < to; i++) {
      const s = lay.slots[i]!,
        b = boxes[s.index],
        k = i - from;
      if (taken.has(i)) at.makeScale(0, 0, 0);
      else place(s);
      for (const m of shells) m.setMatrixAt(k, at);
      shells[1]?.setColorAt(k, ink.set(b?.fill ?? "#222"));
      cell().setXYZW(k, ...sheet.at(b?.cell ?? 0));
      fade().setX(k, b?.gone ? 0.62 : 0);
    }
    for (const m of shells) {
      m.count = to - from;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (size) cell().needsUpdate = fade().needsUpdate = true;
  }

  /* ---------- ป้ายคั่น ---------- */
  const plate = part(kit, "divider"),
    plateMat = keep((plate.material as THREE.MeshStandardMaterial).clone());
  plateMat.color.set(tone.divider);
  // ป้ายชื่ออยู่ต่ำกว่าผิวชั้น ไม่บังก้นกล่อง
  const drop = { wood: -1.42, plain: -1.05, steel: -1.3 }[look];
  const signs = new Map<number, { group: THREE.Group; free(): void }>();
  function showSigns() {
    for (const [i, s] of signs) {
      const row = lay.signs[i]?.row ?? -1;
      if (row >= first && row < first + count) continue;
      s.free();
      signs.delete(i);
    }
    lay.signs.forEach((s, i) => {
      if (signs.has(i) || s.row < first || s.row >= first + count) return;
      const group = new THREE.Group(),
        p = new THREE.Mesh(plate.geometry, plateMat),
        face = signFace(s, tone),
        mat = face.material as THREE.MeshBasicMaterial;
      p.position.x = 0.24;
      p.castShadow = true;
      face.position.x += 0.08;
      face.position.y = drop;
      face.position.z = SHELF.front + 0.34;
      group.add(p, face);
      group.position.set(s.x, floorOf(s.row), 0);
      world.add(group);
      signs.set(i, {
        group,
        free() {
          group.removeFromParent();
          face.geometry.dispose();
          mat.map?.dispose();
          mat.dispose();
        },
      });
    });
  }
  const dropSigns = () => {
    signs.forEach((s) => s.free());
    signs.clear();
  };

  /* ---------- กล้อง ---------- */
  const tall = () => el.clientHeight / ppc;
  function aim() {
    camera.position.set(
      width / 2,
      -(top + el.clientHeight / 2) / ppc,
      FACE_Z + tall() / 2 / Math.tan((FOV * Math.PI) / 360),
    );
    camera.updateMatrixWorld();
  }
  /** แถวที่เห็นตอนนี้ เผื่อบนล่างข้างละแถว · เลื่อนข้ามแถวแล้วค่อยย้ายของ */
  function near(force: boolean) {
    const want = Math.floor(top / ppc / SHELF.row) - 1;
    if (!force && want === first) return;
    first = want;
    boards.forEach((g, k) => {
      const row = first - 1 + k;
      g.visible = row >= -1 && row < lay.rows;
      g.position.y = floorOf(row);
    });
    fill();
    showSigns();
    light.over(width / 2, floorOf(first + count / 2 - 1), Math.max(width, count * SHELF.row) * 0.62);
    shade();
  }
  function fit() {
    if (!el.clientHeight) return;
    aim();
    const need = Math.ceil(tall() / SHELF.row) + 3;
    if (need === count) return;
    count = need;
    buildBoards();
    near(true);
  }

  return {
    view,
    world,
    shade,
    tint(id) {
      tintPlastic(shellMat, id, true);
      shade();
    },
    lay(next, layout, wide, scale) {
      const rebuild = wide !== width;
      [boxes, lay, width, ppc] = [next, layout, wide, scale];
      starts = [];
      lay.slots.forEach((s, i) => (starts[s.row] ??= i));
      starts.push(lay.slots.length);
      dropSigns();
      aim();
      if (rebuild) count = 0;
      if (Math.ceil(tall() / SHELF.row) + 3 !== count) fit();
      else near(true);
    },
    scroll(y) {
      top = y;
      aim();
      near(false);
      view.draw();
    },
    take(slots) {
      taken = slots;
      fill();
      shade();
    },
    spot(slot, to) {
      const s = lay.slots[slot];
      return s ? to.set(s.x, floorOf(s.row) + CASE.h / 2, CASE_Z) : to;
    },
    dispose() {
      dropSigns();
      shells.forEach((m) => m.dispose());
      trash.forEach((x) => x.dispose());
      view.dispose();
    },
  };
}
