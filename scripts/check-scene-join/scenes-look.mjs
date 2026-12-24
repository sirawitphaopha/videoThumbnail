// ฉากของ check-scene-join.mjs ส่วนหน้าตา วัดทุกสถานะของหน้าต่างตัดกับแผงรวม สองขนาดจอ สว่างกับมืด (แผน encode ชั้น 2.5)
import {
  CUT,
  JOIN,
  SC,
  choose,
  close,
  measured,
  openCut,
  openPanel,
  planned,
  progress,
  says,
  visible,
} from "./kit.mjs";
import { ODD, both, listOf } from "./sim-films.mjs";

const hold = (t, at) => t.eva((at) => (window.__join.hold = at), at);

/** ของที่อยู่ต่ำสุดเหนือแถบปุ่มห่างจากแถบกี่จุด น้อยกว่าแปดตาเห็นว่าติดกัน */
const footGap = (t) =>
  t.eva(
    ([root, go]) => {
      const foot = document.querySelector(go).parentElement,
        above = [...document.querySelectorAll(`${root} *`)].filter(
          (e) => !e.contains(foot) && !foot.contains(e) && e.checkVisibility(),
        );
      return Math.round(
        foot.getBoundingClientRect().top - Math.max(...above.map((e) => e.getBoundingClientRect().bottom)),
      );
    },
    [CUT, `${CUT} ${SC.go}`],
  );

async function cutting(t) {
  const shot = (name) => t.shot(`หน้าตา ตัด ${name} ${t.width}${t.tone ? " มืด" : ""}`, CUT);
  await openCut(t, "long");
  await planned(t, CUT);
  await choose(t, CUT, "copy");
  await measured(t, CUT, "ไม่เข้ารหัสใหม่");
  t.same("หน้าต่างไม่โดนอะไรทับ อยู่ในจอทั้งใบ", await t.eva((css) => window.__measure.poke(css), CUT), []);
  const gap = await footGap(t);
  t.check("เนื้อหาไม่ชิดแถบปุ่ม", gap >= 8, `ห่าง ${gap} px`);
  const size = async () => {
      const b = await t.box(CUT);
      return [Math.round(b.width), Math.round(b.height)];
    },
    was = await size();
  await shot("ไม่เข้ารหัสใหม่");
  await choose(t, CUT, "encode");
  t.same("สลับวิธีแล้วกรอบไม่เปลี่ยนขนาด", await size(), was);
  await measured(t, CUT, "เข้ารหัสใหม่");
  await shot("เข้ารหัสใหม่");
  await choose(t, CUT, "copy");
  await hold(t, 0.4);
  await t.one(`${CUT} ${SC.go}`).click();
  await progress(t, CUT, 40);
  await measured(t, CUT, "กำลังทำ");
  await shot("กำลังทำ");
  await hold(t, null);
  await visible(t, `${CUT} ${SC.saved}`);
  await measured(t, CUT, "เสร็จแล้ว");
  await shot("เสร็จแล้ว");
  await close(t, CUT);
}

async function joining(t) {
  const shot = (name) => t.shot(`หน้าตา รวม ${name} ${t.width}${t.tone ? " มืด" : ""}`);
  await openPanel(t, ["long", "bare", "last"]);
  await planned(t, JOIN);
  await measured(t, JOIN, "ต่อตรง ๆ");
  await shot("ต่อตรง ๆ");
  await choose(t, JOIN, "encode");
  await measured(t, JOIN, "เข้ารหัสใหม่");
  await shot("เข้ารหัสใหม่");
  await close(t, JOIN);
  // ช่องติ๊กเป็นกล่องอยู่แล้ว ไม่ต้องมีไอคอน
  await measured(t, "[data-sp-panel]", "รายชื่อกับรายการที่บันทึกไว้", "[data-sp-row]");
  await t.shot(`หน้าตา รายชื่อ ${t.width}${t.tone ? " มืด" : ""}`, "[data-sp-panel]");
  await t.eva((odd) => (window.__join.odd = odd), {
    bare: { ...ODD.fps, ...ODD.audio },
    last: { ...ODD.codec, ...ODD.color },
  });
  await openPanel(t, ["long", "bare", "last"]);
  await says(t, `${JOIN} ${SC.why}`, /ฉากแรก/);
  await measured(t, JOIN, "ต่อตรง ๆ ไม่ได้สี่เหตุผล");
  await shot("ต่อตรง ๆ ไม่ได้");
}

const screens = [
  { size: [1280, 800] },
  { size: [1280, 800], tone: "night" },
  { size: [2560, 1440] },
  { size: [2560, 1440], tone: "night" },
];
const named = (what, s) => `หน้าตา ${what} ${s.size[0]}${s.tone ? " มืด" : ""}`;
export const lookScenes = screens.flatMap((s) => [
  { ...s, name: named("ตัด", s), run: cutting },
  {
    ...s,
    name: named("รวม", s),
    sim: { scenes: both(), lists: [listOf("sea", "ทะเลของทั้งสองเรื่องที่ชื่อยาวจนต้องตัดให้พอดี", ["named", "pier", "last"])] },
    run: joining,
  },
]);
