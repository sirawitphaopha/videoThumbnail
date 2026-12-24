// รูปโค้งของเสียง ค่าของไฟล์ที่รวม แถบภาพของฉากสั้นมาก และเลขกับหน่วยไม่ขาดบรรทัด ของ check-scene-join.mjs (BUGS ข้อ 1135)
import { JOIN, CUT, SC, openPanel, openCut, planned, choose, said, says, until, visible, close, fill } from "./kit.mjs";

const inJ = (c) => `${JOIN} ${c}`;

async function curves(t) {
  await openPanel(t, ["named", "bare", "last"]);
  await planned(t, JOIN);
  await choose(t, JOIN, "encode");
  t.check("ยังไม่ตั้งความยาว เลือกโค้งไม่ได้และบอกเหตุ", !(await t.able(inJ(`${SC.fade(0)} [data-sc-curve]`))).on);
  await fill(t, inJ(SC.fade("all")), 5);
  t.same(
    "เกินเพดาน แต่ละรอยได้เท่าที่ยาวได้",
    await t.eva(() =>
      [...document.querySelectorAll("[data-sc-join-row] [data-sc-seconds]")].map((e) => Number(e.value)),
    ),
    [4.16, 2.08],
  );
  t.check("เข้ารหัสใหม่ บอกก่อนกดว่าไฟล์ไม่มีซับ", await says(t, JOIN, /ไม่มีซับกับบท/));
  await t.one(inJ(`${SC.fade(0)} [data-sc-curve]`)).click();
  const cut = await t.eva(() =>
    [...document.querySelectorAll("[data-sc-curve-pick] .opt-t")]
      .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth)
      .map((e) => e.textContent),
  );
  t.same("ชื่อโค้งครบสิบแบบ ไม่โดนตัด", [cut, await t.count("[data-sc-curve-pick]")], [[], 10]);
  const m = await t.eva(() => {
    const r = document.querySelector("[data-sp-menu]").getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  });
  t.check("รายการโค้งอยู่ในจอ", m);
  await t.shot("เมนูโค้ง");
  await t.one('[data-sc-curve-pick="hsin"]').click();
  t.same(
    "เปลี่ยนเฉพาะรอยนี้",
    await t.eva(() =>
      [...document.querySelectorAll("[data-sc-join-row] [data-sc-curve]")].map((e) => e.dataset.scCurve),
    ),
    ["hsin", "tri"],
  );
  await t.one(inJ(SC.go)).click();
  t.same("ส่งโค้งกับความยาวตามที่เห็น", (await t.sent("scene_join")).joins, [
    { fade: 4.16, curve: "hsin" },
    { fade: 2.08, curve: "tri" },
  ]);
}

async function specs(t) {
  await openPanel(t, ["named", "last"]);
  await planned(t, JOIN);
  await choose(t, JOIN, "encode");
  await t.one("[data-sc-specs]").click();
  await t.one('[data-pic-f="fps"] .dd').click();
  await t.page.locator(".opt:visible", { hasText: "30 fps" }).last().click();
  await t.one('[data-pic-f="short"] .dd').click();
  await t.page.locator(".opt:visible", { hasText: "720" }).first().click();
  await t.shot("ค่าที่เลือกเอง");
  await t.one("[data-sc-done]").click();
  t.check(
    "แผงบอกขนาดกับเฟรมเรตใหม่",
    await says(t, inJ("[data-sc-specs]"), /1280 × 720 30 fps/),
    await said(t, inJ("[data-sc-specs]")),
  );
  t.check("เฟรมเรตเปลี่ยน บอกว่าราว", await says(t, inJ(SC.frames), /จะได้ราว 725 เฟรม/), await said(t, inJ(SC.frames)));
  await t.one(inJ(SC.go)).click();
  const { picture } = (await t.sent("scene_join")).job.spec;
  t.same(
    "ส่งขนาด เฟรมเรต วิธีจัดภาพ",
    [picture.short, picture.filters.fps, picture.aspectFit, picture.filters.enlarge],
    [720, { mode: "cfr", value: "30" }, "pad", true],
  );
}

async function film(t) {
  await openCut(t, "tiny");
  await planned(t, CUT);
  await until(t, () => document.querySelectorAll(".sm-part img").length >= 6);
  const shown = await t.eva(() =>
    [...document.querySelectorAll(".sm-part")].map((p) => [
      p.className.replace("sm-part ", ""),
      [...p.querySelectorAll("img")].map((e) => window.__scene.frameOf(e.src)),
    ]),
  );
  t.check(
    "ส่วนที่เป็นฉากมีแต่เฟรมในฉาก",
    shown.find(([k]) => k === "take")[1].every((f) => f === 1500),
    shown,
  );
  t.check(
    "ส่วนที่เกินเป็นเฟรมก่อนฉากทั้งหมด",
    shown.find(([k]) => k === "early")[1].every((f) => f >= 1440 && f < 1500),
    shown,
  );
  await t.shot("แถบภาพฉากเฟรมเดียว", CUT);
  await choose(t, CUT, "encode");
  await t.one(`${CUT} ${SC.go}`).click();
  await visible(t, `${CUT} ${SC.saved}`);
  t.check("ส่งแล้วกดซ้ำไม่ได้ บอกเหตุ", !(await t.able(`${CUT} ${SC.go}`)).on);
  await t.one(`${CUT} [data-sc-spec] .dd`).click();
  await t.page.locator(".opt:visible").nth(3).click();
  t.check(
    "เปลี่ยนชุดแล้วกดส่งได้อีก",
    await until(t, (c) => document.querySelector(c)?.ariaDisabled !== "true", `${CUT} ${SC.go}`),
  );
  await t.one(`${CUT} ${SC.go}`).click();
  const a = await t.sent("scene_cut", 1),
    b = await t.sent("scene_cut", 2);
  t.check("รอบสองส่งค่าของชุดใหม่", JSON.stringify(a.job.spec) !== JSON.stringify(b.job.spec));
  t.check("บอกที่เก็บไปด้วย", !!b.job.outDir && !!b.job.name, [b.job.outDir, b.job.name]);
}

/** วัดบรรทัดจริงของตัวเลขกับหน่วยในเหตุผลทุกข้อ */
async function unbroken(t) {
  await t.eva(() => (window.__join.odd = { over: { size: "3840 × 2160", fps: "29.97 fps", bits: "10 บิต" } }));
  await openPanel(t, ["named", "over"]);
  await says(t, inJ(SC.why), /3840 × 2160/);
  const split = await t.eva(() => {
    const out = [];
    for (const e of document.querySelectorAll(".sj-say > span")) {
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
        spots = [];
      while (walk.nextNode()) for (let i = 0; i < walk.currentNode.length; i++) spots.push([walk.currentNode, i]);
      const text = spots.map(([n, i]) => n.data[i]).join(""),
        top = (k) => {
          const r = document.createRange();
          r.setStart(...spots[k]);
          r.setEnd(spots[k][0], spots[k][1] + 1);
          return r.getBoundingClientRect().top;
        };
      for (const m of text.matchAll(/[\d.]+\s(×\s\d+|fps|บิต)/g))
        out.push([m[0], Math.abs(top(m.index) - top(m.index + m[0].length - 1)) < 4]);
    }
    return out;
  });
  t.same("ตัวเลขกับหน่วยอยู่บรรทัดเดียวกันทุกคู่", [split.length, split.filter(([, ok]) => !ok)], [6, []]);
  await t.shot("เหตุผลไม่ขาดบรรทัด");
}

async function hadFiles(t) {
  await t.eva(() => {
    window.__openDry = true;
  });
  await openCut(t, "tiny");
  await planned(t, CUT);
  await t.one(`${CUT} ${SC.go}`).click();
  await visible(t, `${CUT} ${SC.saved}`);
  await t.one(`${CUT} [data-sc-reveal]`).click();
  await close(t, CUT);
  // ที่อยู่ยาวแบบของจริง ต้องไม่ดันบรรทัดที่บอกว่าเคยตัดไว้ตกไป
  await t.eva(() => {
    window.__simMore ??= {};
    window.__simMore.grab_clips_dir = () => "D:\\ภาพเคลื่อนไหวของฉัน\\ชุดที่ตัดจากหนังทั้งหมดปีนี้\\ดาวเหนือ (2023) ฉบับผู้กำกับ frames";
  });
  await openCut(t, "tiny");
  await planned(t, CUT);
  await until(t, () => document.querySelector(".an-words")?.textContent.includes("ฉบับผู้กำกับ"));
  const told = await t.eva(() => {
    const box = document.querySelector(".an-words").getBoundingClientRect(),
      line = document.querySelector(".an-words small").getBoundingClientRect();
    return line.height > 10 && line.top >= box.top && line.bottom <= box.bottom + 1;
  });
  t.check("ที่อยู่ยาว ยังเห็นว่าเคยตัดไว้กี่ไฟล์", told);
  await t.shot("เคยตัดไว้แล้ว", CUT);
  await t.one(`${CUT} [data-sc-had]`).click();
  const [a, b] = await t.eva(() => window.__openDryLog);
  t.check("เปิดหน้าต่างใหม่ บอกว่าเคยตัดไว้ และเปิดไฟล์เดิมได้", !!a && a === b, [a, b]);
}

export const fineScenes = [
  { name: "รูปโค้ง", run: curves },
  { name: "ค่าของไฟล์ที่รวม", run: specs },
  { name: "แถบภาพ", run: film },
  { name: "ตัวเลขไม่ขาด", run: unbroken },
  { name: "เคยตัดไว้", run: hadFiles },
];
