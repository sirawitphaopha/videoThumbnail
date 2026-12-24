// ฉากในหน้า encode ป้ายในแถวคิวกับบรรทัดใต้ตัวเลือก HDR (แผน encode ชั้น 5.2)
import { DYN } from "./names.mjs";

const ALL = [
  { file: "disc" },
  { file: "dolby8" },
  { file: "dolby5" },
  { file: "plus" },
  { file: "hdr10" },
  { file: "main" },
];
const setSpec = (t, n, patch) =>
  t.enc(
    ([n, patch]) => {
      const S = window.__enc,
        item = S.queue.items[n],
        spec = structuredClone(item.job.spec);
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.split("."),
          last = keys.pop();
        keys.reduce((o, k) => o[k], spec)[last] = value;
      }
      return S.commands.venc_queue_set({ ids: [item.id], spec });
    },
    [n, patch],
  );

const rows = {
  name: "ป้ายในแถว",
  weight: 20,
  sim: { seed: ALL },
  async run(t) {
    await t.part("ทุกแบบ", async () => {
      for (const [n, name] of ["แผ่น", "8.1", "โปรไฟล์ 5", "HDR10+"].entries()) await t.rowRight(name, n);
      const ids = (await t.items()).map((i) => i.id);
      t.same("แผ่นขึ้นสองป้าย บอกโปรไฟล์ของไฟล์ใหม่", await t.shown(`[data-enc-row="${ids[0]}"] :is(${DYN.anyHint})`), [
        "DV 8.1",
        "HDR10+",
      ]);
      const plain = await t.count(`:is([data-enc-row="${ids[4]}"], [data-enc-row="${ids[5]}"]) :is(${DYN.anyHint})`);
      t.check("HDR10 ธรรมดากับหนังทั่วไปไม่มีป้าย", plain === 0, plain);
      await t.shot("ป้ายในแถว");
    });
    await t.part("ถามเฉพาะที่จำเป็น", async () => {
      const asked = await t.enc(() => window.__enc.dynAsks.map((j) => j.src)),
        want = await t.enc(() => ["disc", "dolby8", "dolby5", "plus"].map((f) => window.__enc.files[f].path));
      t.same("ถาม Rust เฉพาะเรื่องที่มีข้อมูล เรื่องละครั้ง", [...asked].sort(), [...want].sort());
    });
    await t.part("ค่าเปลี่ยนแล้วป้ายเปลี่ยน", async () => {
      await setSpec(t, 0, { "video.encoder": "x264", "video.bits": 10 });
      await t.rowRight("ใช้ x264", 0);
      await setSpec(t, 1, { container: "ts" });
      await t.rowRight("ใส่ TS", 1);
      await setSpec(t, 3, { "picture.aspect": "1:1" });
      await t.rowRight("เปลี่ยนสัดส่วน", 3);
      const bad = await t.enc(
        (css) =>
          [...document.querySelectorAll(css)].filter(
            (e) => (e.dataset.encDv ?? e.dataset.encPlus) === "drop" && !e.classList.contains("bad"),
          ).length,
        DYN.anyHint,
      );
      t.check("ป้ายที่ข้อมูลหายเป็นสีเตือน", bad === 0, bad);
      await t.shot("ป้ายที่ข้อมูลหาย");
    });
  },
};

const pane = {
  name: "ใต้ตัวเลือก HDR",
  weight: 25,
  sim: { seed: ALL },
  async run(t) {
    await t.part("แผ่น", async () => {
      await t.pick(0);
      await t.has(DYN.line("convert81"));
      const said = await t.shown(DYN.line()),
        want = await t.enc(() => window.__enc.dynamicRows(window.__enc.queue.items[0].job));
      t.check("บอกว่าแปลงเป็นอะไรและเสียอะไร", said[0]?.includes(want[0].name) && said[0].includes("12 บิต"), said);
      t.check("บอกว่าเก็บ HDR10+ ทุกเฟรม", said[1] === "เก็บ HDR10+ ไว้ทุกเฟรม", said);
      t.check("แถวบิตและสีบอกว่าไฟล์ใหม่เป็น Dolby Vision", (await t.text(DYN.bits)).includes("Dolby Vision"));
      await t.shot("แผ่น");
    });
    await t.part("เหลือ HDR10", async () => {
      const from = await t.mark();
      await t.segment(DYN.hdr, "เหลือ HDR10");
      const call = await t.sent("venc_queue_set", from);
      t.check("ส่งค่าไปให้ Rust", call.args.spec.video.hdr === "hdr10", call.args.spec?.video?.hdr);
      t.check("บรรทัดบอกว่าไม่ไปด้วยเพราะอะไร", await t.says(DYN.line("drop"), "เพราะเลือกให้เหลือ HDR10 ไว้"));
      t.check("แถวบิตและสีเปลี่ยนเป็น HDR10", await t.reads(DYN.bits, /HDR10$/), await t.text(DYN.bits));
      await t.rowRight("เลือกเหลือ HDR10", 0);
      await t.shot("เหลือ HDR10");
    });
    await t.part("โปรไฟล์ 5", async () => {
      await t.pick(2);
      t.check("เตือนว่าเปิดบนจออื่นแล้วสีเพี้ยน", await t.says(DYN.line("keep"), "สีเพี้ยน ต้นฉบับก็เป็นแบบนี้"));
    });
    await t.part("HDR10 ธรรมดา", async () => {
      await t.pick(4);
      await t.has(DYN.hdr);
      const names = await t.enc(
        (css) => [...document.querySelectorAll(`${css} .seg button`)].map((b) => b.innerText.trim()),
        DYN.hdr,
      );
      t.same("ไม่มีอะไรให้เอาออก จึงไม่มีตัวเลือกเหลือ HDR10", names, ["คงสี HDR", "แปลงเป็นภาพธรรมดา"]);
      t.check("ไม่มีบรรทัดเรื่องข้อมูลรายฉาก", (await t.count(DYN.say)) === 0);
    });
    await t.part("หลายเรื่อง", async () => {
      await t.pick(1, 2, 3, 5);
      await t.has(DYN.line());
      const said = await t.shown(DYN.line());
      t.check(
        "รวมเหตุเดียวกันเป็นบรรทัดเดียว บอกจำนวนเรื่อง",
        said.length === 3 && said.every((l) => l.startsWith("1 เรื่อง ")),
        said,
      );
      await t.shot("หลายเรื่อง");
    });
    await t.part("ถามไม่สำเร็จ", async () => {
      await t.enc(() => (window.__enc.dynFail = "อ่านไม่ได้"));
      await t.load([{ file: "dolby8", title: "ถามไม่ได้" }]);
      await t.until(() => window.__enc.dynAsks.at(-1)?.src === window.__enc.files.dolby8.path);
      await t.page.waitForTimeout(500);
      t.check("ไม่ขึ้นป้ายที่ไม่รู้ว่าจริงไหม", (await t.count(DYN.anyHint)) === 0);
    });
  },
};
export const queueScenes = [rows, pane];
