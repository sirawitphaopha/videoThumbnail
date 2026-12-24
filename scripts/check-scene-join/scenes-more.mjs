// เล่นข้ามเรื่อง รายการหลายรายการ เลิกทำ และชื่อรายการ ของ check-scene-join.mjs (BUGS ข้อ 1135)
import { HARBOR, brief, both, listOf } from "./sim-films.mjs";
import {
  JOIN,
  SC,
  openPanel,
  planned,
  choose,
  said,
  says,
  until,
  visible,
  hidden,
  rows,
  ordered,
  close,
  fill,
  tick,
  dragRow,
} from "./kit.mjs";

const inJ = (c) => `${JOIN} ${c}`;
const openList = async (t, id) => {
  await t.one(`${SC.list(id)} button`).click();
  await visible(t, JOIN);
};
const five = ["หนึ่ง", "สอง", "สาม", "สี่", "ห้า"].map((n, i) =>
  listOf(`l${i + 1}`, `รายการ${n}`, ["named", "bare", "last"]),
);

/** เล่นสลับสองเรื่อง จดทุกเฟรมว่าภาพว่างไหม แถวไหนเล่นอยู่ */
async function across(t) {
  await openList(t, "mix");
  await planned(t, JOIN);
  await t.eva(() => {
    const log = (window.__p = []);
    const look = () => {
      const row = document.querySelector('[data-sc-join-row][aria-current="true"]')?.dataset.scJoinRow ?? null,
        cover = document.querySelector("[data-sc-cover] img"),
        shot = document.querySelector("[data-sp-shot]"),
        movie = window.__watch().movie,
        frame = Number(document.querySelector("[data-sp-stage]")?.dataset.frame);
      const last = log.at(-1),
        now = {
          row,
          movie: movie?.split("\\").pop(),
          cover: !!cover && cover.complete && cover.naturalWidth > 0,
          pic: !!(cover || shot) || window.__watch().playing,
          frame,
        };
      if (
        !last ||
        last.row !== row ||
        last.movie !== now.movie ||
        last.cover !== now.cover ||
        last.pic !== now.pic ||
        last.frame !== frame
      )
        log.push({ ...now, t: Math.round(performance.now()) });
      requestAnimationFrame(look);
    };
    look();
  });
  await t.one(inJ(SC.play)).click();
  await until(t, () => window.__p.some((x) => x.row) && window.__p.at(-1).row === null);
  const log = await t.eva(() => window.__p),
    order = log.map((x) => x.row).filter((r, i, a) => r && r !== a[i - 1]);
  t.same("เล่นสลับสองเรื่องตามลำดับ", order, ["one", "gone", "two", "fog"]);
  const swaps = log.filter((x, i) => i && x.movie !== log[i - 1].movie);
  t.check("ทุกครั้งที่เปลี่ยนไฟล์มีภาพคลุมที่โหลดแล้ว", swaps.length >= 3 && swaps.every((x) => x.cover), swaps);
  t.check("ไม่มีจังหวะที่จอว่างระหว่างเล่น", !log.some((x) => x.row && !x.pic), log.filter((x) => x.row && !x.pic).slice(0, 4));
  const gaps = swaps.map((x) => {
    const end = log.find((y) => y.t > x.t && !y.cover);
    return end ? end.t - x.t : null;
  });
  t.check(
    "เปลี่ยนไฟล์แล้วเล่นต่อในสองวินาที",
    gaps.every((g) => g !== null && g < 2000),
    gaps,
  );
  t.check("จบแล้วหยุด ภาพคลุมออก", !(await t.count("[data-sc-cover]")) && !(await t.eva(() => window.__watch().playing)));
  t.same("กลับมาเล่นวนได้ ปุ่มกลับเป็นเล่นต่อกัน", (await said(t, inJ(SC.play))).includes("เล่นต่อกัน"), true);
}

async function manyLists(t) {
  t.same("ห้ารายการ เห็นสองก่อน", await t.count(SC.list()), 2);
  await t.one("[data-sc-more]").click();
  t.same("กดดูอีกเห็นครบห้า", await t.count(SC.list()), 5);
  await t.one(`${SC.list("l1")} [data-sc-list-remove]`).click();
  await hidden(t, SC.list("l1"));
  t.check("ลบแล้วมีแถบเลิกทำ", await says(t, "[data-sp-removed]", /ลบรายการ รายการหนึ่ง แล้ว/));
  await t.one("[data-sp-removed] button").click();
  t.check("เลิกทำแล้วกลับมา", await visible(t, SC.list("l1")));
  t.same(
    "ลบแล้วคืน ชื่อกับฉากเดิม",
    await t.eva(() => {
      const l = window.__join.lists().find((x) => x.name === "รายการหนึ่ง");
      return l && [l.scenes.length, l.joins.length];
    }),
    [3, 2],
  );
}

async function rename(t) {
  await openList(t, "l1");
  await planned(t, JOIN);
  await t.one(inJ("input[data-sc-name]")).fill("ชื่อใหม่");
  await t.page.keyboard.press("Enter");
  t.check(
    "แก้ชื่อแล้วบันทึกเอง",
    await until(t, () => window.__join.lists().some((l) => l.id === "l1" && l.name === "ชื่อใหม่")),
    await t.eva(() => window.__join.lists()),
  );
  await t.one(inJ("input[data-sc-name]")).fill("");
  await t.page.keyboard.press("Enter");
  await t.page.waitForTimeout(200);
  t.same(
    "ลบชื่อจนว่าง ได้ชื่อเดิมคืนทั้งในช่องและที่เก็บ",
    [
      await t.one(inJ("input[data-sc-name]")).inputValue(),
      await t.eva(() => window.__join.lists().some((l) => l.name === "ชื่อใหม่")),
    ],
    ["ชื่อใหม่", true],
  );
  await choose(t, JOIN, "encode");
  await fill(t, inJ(SC.fade(0)), 0.4);
  t.check(
    "รอยต่อของรายการบันทึกเอง",
    await until(t, () => window.__join.lists().find((l) => l.id === "l1").joins[0].fade === 0.4),
  );
  await t.one(inJ("[data-sc-grip]")).focus();
  await t.page.keyboard.press("Control+z");
  t.check(
    "Ctrl+Z คืนรอยต่อและบันทึก",
    await until(t, () => window.__join.lists().find((l) => l.id === "l1").joins[0].fade === 0),
  );
  await t.eva(() => (window.__scene.fails = { scene_list_save: "ดิสก์เต็ม" }));
  await t.one(SC.grip("last")).focus();
  for (const _ of [1, 2]) await t.page.keyboard.press("ArrowUp");
  t.check(
    "บันทึกไม่ลง ปุ่มไม่บอกว่าเก็บแล้ว กดลองใหม่ได้",
    (await says(t, inJ(SC.keep), /เก็บรายการ/)) && (await t.able(inJ(SC.keep))).on,
  );
  await t.eva(() => (window.__scene.fails = {}));
  await t.one(inJ(SC.keep)).click();
  t.check(
    "กดแล้วลงตามที่เห็น",
    (await says(t, inJ(SC.keep), /เก็บแล้ว/)) &&
      (await until(t, () => window.__join.lists().find((l) => l.id === "l1").scenes[0] === "last")),
  );
  await close(t, JOIN);
  t.check("ปิดแล้วชื่อใหม่อยู่ในรายชื่อ", await says(t, SC.list("l1"), /ชื่อใหม่/));
}

async function ticksKeep(t) {
  await tick(t, ["named", "last"]);
  await openList(t, "l1");
  await close(t, JOIN);
  t.check("เปิดรายการแล้วปิด ฉากที่ติ๊กไว้ยังอยู่", await says(t, "[data-sp-join]", /รวม 2 ฉาก/));
  await openPanel(t, ["named", "last"]);
  await t.one(`${SC.row("last")} [data-sc-out]`).click();
  t.check(
    "เอาออกจากการรวมแล้วเหลือฉากเดียว กดรวมไม่ได้",
    (await until(t, () => document.querySelectorAll("[data-sc-join-row]").length === 1)) &&
      !(await t.able(inJ(SC.go))).on,
  );
  await t.shot("เหลือฉากเดียว");
  await t.one(SC.grip("named")).focus();
  await t.page.keyboard.press("Control+z");
  t.check("Ctrl+Z ได้ฉากที่เอาออกคืน", await ordered(t, ["named", "last"]), await rows(t));
  await close(t, JOIN);
  await t.one("[data-sp-uncheck]").click();
  t.check("ล้างที่เลือกทั้งหมด", await says(t, "[data-sp-join]", /เลือก 2 ฉาก/));
}

async function escapes(t) {
  await openPanel(t, ["named", "last"]);
  await planned(t, JOIN);
  await t.eva(() => (window.__join.hold = 0.4));
  await t.one(inJ(SC.go)).click();
  await visible(t, inJ(SC.stop));
  await t.page.keyboard.press("Escape");
  t.check(
    "Esc ระหว่างรวมคือหยุด แผงยังเปิด",
    (await until(t, () => window.__scene.calls.some((c) => c.cmd === "scene_stop"))) && (await visible(t, inJ(SC.go))),
  );
  await t.page.keyboard.press("Escape");
  t.check("Esc อีกครั้งปิดแผง", await hidden(t, JOIN));
}

async function wide(t) {
  await openPanel(
    t,
    Array.from({ length: 24 }, (_, i) => `m${i}`),
  );
  await planned(t, JOIN);
  for (const how of ["copy", "encode"]) {
    await choose(t, JOIN, how);
    await t.drawn();
    const over = await t.eva(() => {
      const box = document.querySelector(".sj-gain").getBoundingClientRect();
      return [...document.querySelectorAll(".sj-gain *")]
        .filter((e) => e.getBoundingClientRect().right > box.right - 4)
        .map((e) => e.textContent.slice(0, 20));
    });
    t.same(`${how} กล่องผลไม่ล้นตอน 24 ฉาก`, over, []);
  }
}

async function addMore(t) {
  await openPanel(t, ["named", "bare"]);
  await dragRow(t, "bare", "named");
  await ordered(t, ["bare", "named"]);
  await close(t, JOIN);
  await openPanel(t, ["last"]);
  t.same("สลับแล้วกลับไปติ๊กเพิ่ม ลำดับที่จัดไว้ไม่หาย", await rows(t), ["bare", "named", "last"]);
}

async function deleted(t) {
  await openList(t, "l1");
  t.same("ฉากในรายการที่ถูกลบไปแล้วไม่ขึ้น", await rows(t), ["one", "two"]);
}

/** เปิดเรื่องอื่นระหว่างเล่นต่อกัน เดิมแถวค้างว่าเล่นอยู่แล้วพาไปฉากถัดไปเองทีหลัง (BUGS ข้อ 1147) */
async function leaving(t) {
  const row = () => document.querySelector('[data-sc-join-row][aria-current="true"]')?.dataset.scJoinRow ?? null,
    at = () => window.__watch().movie;
  await openList(t, "mix");
  await planned(t, JOIN);
  await t.one(inJ(SC.play)).click();
  t.check("กดเล่นแล้วบอกว่าเล่นฉากไหน", await until(t, row));
  await t.eva((path) => window.__watchOpen(path, null, 5000), HARBOR.path);
  t.check(
    "เปิดเรื่องอื่นแล้วเลิกเล่นต่อกัน",
    await until(t, () => !document.querySelector('[data-sc-join-row][aria-current="true"]')),
  );
  await t.page.waitForTimeout(2500);
  t.same("อยู่เรื่องที่เปิด ไม่พาไปฉากถัดไป", [await t.eva(at), await t.eva(row)], [HARBOR.path, null]);
}

const SECRET = "ลับเฉพาะ",
  grown = (key) => ({
    key,
    a: 240,
    b: 264,
    name: `${SECRET} ${key}`,
    title: `${SECRET} เรื่องหนึ่ง`,
    adult: true,
    path: `D:\\ผู้ใหญ่\\${SECRET}.mkv`,
  });
/** ชื่อรายการมาจากชื่อเรื่อง ของคลังผู้ใหญ่ต้องไม่ขึ้นตอนเปิดหนังทั่วไป และกลับกัน (BUGS ข้อ 1145) */
async function sides(t) {
  const shown = () => [...document.querySelectorAll("[data-sc-playlist]")].map((e) => e.dataset.scPlaylist).join();
  t.check("เปิดหนังทั่วไป เห็นรายการของหนังทั่วไป", await until(t, shown), await t.eva(shown));
  t.same("เปิดหนังทั่วไป มีรายการเดียว", await t.eva(shown), "plain");
  t.check(
    "ทั้งหน้าไม่มีชื่อของคลังผู้ใหญ่ รวมคำตอนชี้",
    await t.eva((w) => !document.querySelector("[data-scenepage]").innerHTML.includes(w), SECRET),
  );
  await t.eva((path) => window.__watchOpen(path, null, 5000), grown("g1").path);
  t.check(
    "เปิดเรื่องของคลังผู้ใหญ่ เห็นเฉพาะรายการของคลังนั้น",
    await until(
      t,
      () => [...document.querySelectorAll("[data-sc-playlist]")].map((e) => e.dataset.scPlaylist).join() === "grown",
    ),
    await t.eva(shown),
  );
}

/** ติ๊กไว้ของคลังหนึ่ง เปิดเรื่องของอีกคลังแล้วไม่เห็น กลับมาแล้วยังอยู่ (BUGS ข้อ 1148) */
async function ticksBySide(t) {
  const open = (path) => t.eva((path) => window.__watchOpen(path, null, 5000), path),
    row = (id) => `[data-sp-row="${id}"]`;
  await open(grown("g1").path);
  await visible(t, row("g1"));
  await tick(t, ["g1", "g2"]);
  t.check("ติ๊กแล้วมีปุ่มรวม", await visible(t, "[data-sp-join]"));
  await open(HARBOR.path);
  await visible(t, row("gone"));
  t.check("เปิดหนังทั่วไป ไม่มีของที่ติ๊กไว้", !(await t.able("[data-sp-join]")).on);
  await tick(t, ["gone"]);
  t.check(
    "ทั้งหน้าไม่มีชื่อของคลังผู้ใหญ่",
    await t.eva((w) => !document.querySelector("[data-scenepage]").innerHTML.includes(w), SECRET),
  );
  await open(grown("g1").path);
  await visible(t, row("g1"));
  await t.one("[data-sp-join]").click();
  await visible(t, JOIN);
  t.same("กลับมาแล้วที่ติ๊กไว้ยังอยู่ครบ", await rows(t), ["g1", "g2"]);
}

export const moreScenes = [
  { name: "ติ๊กแยกสองคลัง", sim: { scenes: [...brief(), grown("g1"), grown("g2")] }, run: ticksBySide },
  {
    name: "เปิดเรื่องอื่นระหว่างเล่น",
    sim: { scenes: brief(), lists: [listOf("mix", "สามฉาก", ["one", "two", "three"])] },
    run: leaving,
  },
  {
    name: "รายการของสองคลัง",
    sim: {
      scenes: [...brief(), grown("g1"), grown("g2")],
      lists: [listOf("grown", `${SECRET} รวม`, ["g1", "g2"]), listOf("plain", "ทะเลสองฉาก", ["one", "two"])],
    },
    run: sides,
  },
  {
    name: "เล่นข้ามเรื่อง",
    sim: {
      scenes: [...brief(), ...both().filter((s) => s.key === "fog")],
      lists: [listOf("mix", "สลับสองเรื่อง", ["one", "gone", "two", "fog"])],
    },
    run: across,
  },
  { name: "หลายรายการ", sim: { lists: five }, run: manyLists },
  { name: "ชื่อรายการ", sim: { lists: five }, run: rename },
  { name: "ที่ติ๊กไว้", sim: { lists: five }, run: ticksKeep },
  { name: "Esc", run: escapes },
  { name: "24 ฉาก", many: 24, run: wide },
  { name: "ติ๊กเพิ่ม", run: addMore },
  {
    name: "ฉากในรายการถูกลบ",
    sim: { scenes: brief(), lists: [listOf("l1", "มีฉากหาย", ["one", "ไม่มีแล้ว", "two"])] },
    run: deleted,
  },
];
