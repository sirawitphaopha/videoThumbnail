// ทางเดินของห้องลองค่าที่คนใช้จริงแต่ฉากหลักไม่ได้กด บิตเรต ตั้งทั้งคิว ค่าหลายส่วน เปิดจากหน้าฉาก เปิดระดับที่กดก่อน (แผน encode ชั้น 4.2)
// ใช้กับหน้าจริงเท่านั้น หน้าตัวแทนไม่มีหน้าฉากกับหน้าเทียบตัวจริง · กราฟคะแนนอยู่ scenes-paths-score.mjs
import { UI, WIN } from "../check-encode-adv/names.mjs";
import { CUT, choose, openCut } from "../check-scene-join/kit.mjs";
import { pathScoreScenes } from "./scenes-paths-score.mjs";
import { LAB, ROOM } from "./names.mjs";

const MAIN = [{ file: "main" }, { file: "hdr10" }];
const steer = (t, rate) =>
  t.enc((rate) => {
    const { queue, changed, fullSpec } = window.__enc;
    for (const i of queue.items)
      i.job.spec = fullSpec({
        ...i.job.spec,
        video: {
          ...i.job.spec.video,
          rate: { ...i.job.spec.video.rate, ...rate },
        },
      });
    changed();
  }, rate);

async function byBitrate(t) {
  await steer(t, { mode: "bitrate", kbps: 5000 });
  await t.part("ลองบิตเรต", async () => {
    await t.pickItem(0);
    await t.enter("rate.kbps");
    t.same("ค่าตั้งต้นห่างกันเป็นเท่า มีค่าที่ใช้อยู่", await t.values(), ["2500", "3800", "5000", "7500", "10000"]);
    const run = await t.whole(["2500", "5000"]);
    t.same("ส่งช่องบิตเรต", run.ask.vary, {
      field: "rate.kbps",
      values: ["2500", "5000"],
    });
    await t.tap(LAB.in("2500", "use"));
    await t.until(() => window.__enc.queue.items[0].job.spec.video.rate.kbps === 2500);
    const { rate } = await t.video();
    t.same("ใช้แล้วยังคุมด้วยบิตเรต", [rate.mode, rate.kbps], ["bitrate", 2500]);
  });
  await steer(t, { mode: "size", sizeMb: 700 });
  await t.part("ลองขนาดไฟล์", async () => {
    await t.enter("rate.sizeMb");
    t.check("มีขนาดที่ใช้อยู่ด้วย", (await t.values()).includes("700"), await t.values());
    await t.tap(LAB.close);
  });
  await steer(t, { mode: "lossless" });
  t.check(
    "Lossless ไม่มีค่าให้ลอง ไม่มีปุ่ม",
    await t.until(() => !document.querySelector("[data-enc-quality] [data-lab-open]")),
  );
}

/** ตัดช่วงไว้ ฉากที่ลองต้องอยู่ในช่วงนั้น คิวขยับแล้วไม่หาฉากใหม่ */
async function withCut(t) {
  const cutTo = (cut) =>
    t.enc((cut) => {
      window.__enc.queue.items[0].job.cut = cut;
      window.__enc.changed();
    }, cut);
  await t.part("ตัดช่วงไว้", async () => {
    await cutTo([600, 660]);
    await t.enter("rate.crf");
    const run = await t.whole(["18", "24"]);
    t.same("ได้สามฉาก", run.ask.scenes.length, 3);
    t.check(
      "ทุกฉากอยู่ในช่วงที่ตัด",
      run.ask.scenes.every((s) => s.from >= 600 && s.to <= 660),
      run.ask.scenes,
    );
    const asked = await t.enc(() => {
      window.__cutAsked = 0;
      const own = window.__enc.commands.lab_scenes;
      window.__enc.commands.lab_scenes = (a) => {
        window.__cutAsked++;
        return own(a);
      };
      window.__enc.changed();
      return new Promise((go) => setTimeout(() => go(window.__cutAsked), 200));
    });
    t.same("คิวขยับแล้วไม่หาฉากใหม่", asked, 0);
    await t.tap(LAB.close);
    await cutTo(null);
  });
}

async function wholeQueue(t) {
  await t.part("ตั้งทั้งคิว", async () => {
    await t.enter("rate.crf");
    const at = await t.mark(),
      run = await t.whole(["18", "24"]),
      items = await t.items();
    t.same("ลองกับเรื่องแรกของคิว", run.ask.path, items[0].job.src);
    await t.tap(LAB.in("24", "use"));
    const { args } = await t.sent("venc_queue_set", at);
    t.same("ใช้แล้วลงทุกเรื่องที่กำลังตั้ง", args.ids.toSorted(), items.map((i) => i.id).toSorted());
    t.same(
      "ทุกเรื่องได้ค่านั้น",
      (await t.items()).map((i) => i.job.spec.video.rate.crf),
      [24, 24],
    );
  });
}

async function oddFields(t) {
  await t.open(0);
  await t.full(true);
  await t.part("ค่าหลายส่วน", async () => {
    await t.enter("params.deblock", await t.toRow("deblock"));
    t.check(
      "ค่าตั้งต้นไล่ส่วนแรก",
      (await t.values()).every((v) => /^-?\d+:-?\d+$/.test(v)) && (await t.values()).length >= 3,
      await t.values(),
    );
    await t.setValues(["-1:-1", "9:9"]);
    t.check("เกินช่วงแล้วเริ่มไม่ได้", !(await t.enc((css) => window.__lab.able(document.querySelector(css)), LAB.go)));
    const run = await t.whole(["-1:-1", "0:0"]);
    t.same("ส่งครบทั้งสองส่วน", run.ask.vary, {
      field: "params.deblock",
      values: ["-1:-1", "0:0"],
    });
    await t.tap(LAB.in("-1:-1", "use"));
    await t.settled();
    t.same("ใส่กลับทั้งสองส่วน", (await t.lastJob()).spec.video.params.deblock, "-1:-1");
    t.same("แถวที่เพิ่งใส่ค่าสว่างขึ้นให้เห็น", await t.count('[data-adv-f="deblock"][data-lit]'), 1);
  });
  await t.part("ช่องที่ลองแล้วไม่มีอะไรให้เทียบ", async () => {
    await t.tab("misc");
    await t.toRow("max-cll");
    t.same("ป้ายข้อมูลไม่มีปุ่มลอง", await t.count(`${UI.row("max-cll")} [data-lab-open]`), 0);
  });
  await t.part("ช่องที่ค่าแม่ปิดอยู่", async () => {
    const row = await t.toRow("hme-search");
    const b = await t.enc((css) => {
      const e = document.querySelector(css);
      return { กดได้: window.__lab.able(e), บอก: e?.title };
    }, `${row} [data-lab-open]`);
    t.check("ปุ่มจางและบอกว่าเพราะอะไร", !b.กดได้ && /hme/.test(b.บอก), b);
  });
}

/** หน้าฉากใช้หน้าต่างละเอียดบานเดียวกัน แต่ไม่มีคิว เรื่องที่ลองคือหนังของฉาก */
async function fromScene(t) {
  await openCut(t, "named");
  await choose(t, CUT, "encode");
  await t.one(`${CUT} [data-sc-adv]`).click();
  await t.one(`${WIN}[data-ready]`).waitFor();
  await t.eva(() => {
    window.__labAsked = [];
    window.__enc.commands.lab_scenes = ({ path }) => {
      window.__labAsked.push(path);
      return [{ why: "dark", from: 10, to: 14, name: "", note: "" }];
    };
  });
  await t.one("[data-adv-list] [data-lab-open]").click();
  await t.one("[data-lab-scene]").waitFor();
  t.same("ขอฉากของหนังที่ฉากนี้อยู่", await t.eva(() => window.__labAsked), [t.FILM.path]);
  t.check("เริ่มลองได้", (await t.able(LAB.go)).on, await t.able(LAB.go));
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(150);
  t.same("Esc ปิดแค่ห้อง", [await t.count(ROOM), await t.count(WIN)], [0, 1]);
  await t.one("[data-adv-list] [data-lab-open]").click();
  await t.one("[data-lab-scene]").waitFor();
  t.same("เปิดอีกครั้งใช้ฉากที่หาไว้แล้ว", (await t.eva(() => window.__labAsked)).length, 1);
}

async function pressedFirst(t) {
  await t.pickItem(0);
  await t.enter("rate.crf");
  const run = await t.whole(["16", "18", "20", "22", "24"]),
    at = await t.mark();
  await t.tap(LAB.shot("24", 2));
  await t.page.waitForSelector("[data-cmp-img]");
  const cards = () =>
    t.enc(() =>
      [...document.querySelectorAll("[data-cmp-file]")].map((e) => [
        e.innerText.split("\n")[1]?.trim(),
        "on" in e.dataset,
        "base" in e.dataset,
      ]),
    );
  await t.until(() => document.querySelector("[data-cmp-file][data-on]"));
  const seen = await cards(),
    on = seen.find((c) => c[1]);
  t.check("เห็นระดับที่กดก่อน ไม่ใช่ต้นฉบับ", on?.[0] === "crf 24", seen);
  t.same(
    "ต้นฉบับยังเป็นไฟล์แรก",
    seen.findIndex((c) => c[2]),
    0,
  );
  t.same(
    "แถบเฟรมมีห้าเฟรมของฉากนั้น ไม่หาเฟรมทั้งเรื่อง",
    [await t.count("[data-cmp-frame]"), (await t.calls("cmp_pick", at)).length],
    [5, 0],
  );
  for (let n = 1; n <= 5; n++) await t.tap(`[data-cmp-frame="${n}"]`);
  await t.page.waitForTimeout(250);
  const asked = await t.enc(() => window.__enc.cmpShots.map((s) => s.at)),
    { from, to } = run.ask.scenes[2];
  t.check(
    "ทุกเฟรมในแถบอยู่ในไฟล์ลอง",
    asked.every((x) => x >= from - 1e-6 && x < to),
    { asked, from, to },
  );
  t.same("ไม่มีภาพไหนเปิดไม่ได้", await t.count(".cmp-fault svg"), 0);
}

export const pathScenes = [
  { name: "บิตเรตกับขนาดไฟล์", weight: 8, sim: { seed: MAIN }, run: byBitrate },
  { name: "ตัดช่วงแล้วลอง", weight: 8, sim: { seed: MAIN }, run: withCut },
  { name: "ตั้งทั้งคิว", weight: 8, sim: { seed: MAIN }, run: wholeQueue },
  { name: "ช่องที่ไม่ใช่เลขเดี่ยว", weight: 8, sim: { seed: MAIN }, run: oddFields },
  {
    name: "เปิดระดับที่กดก่อน",
    weight: 8,
    sim: { seed: [{ file: "main" }] },
    run: pressedFirst,
  },
  { name: "เปิดจากหน้าฉาก", weight: 8, on: "scene", run: fromScene },
  ...pathScoreScenes,
];
