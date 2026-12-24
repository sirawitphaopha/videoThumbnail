// ฉากเลือกว่าจะแบ่งท่อนไหม บอกว่าจะแบ่งจริงหรือไม่เพราะอะไร เรื่องเดียว หลายเรื่อง ทั้งคิว (แผน encode ชั้น 5.1)
import { LONG, SEG, SHORT } from "./names.mjs";

/** บรรทัดในหัวข้อความเร็วตรงกับที่ Rust จำลองตอบ */
const lineRight = async (t, name, n) => {
  const { can, on, why } = await t.plan(n),
    want = !can ? "cannot" : on ? "on" : "off";
  t.check(`${name} บรรทัดเป็นแบบ ${want}`, await t.has(SEG.line(want)), await t.shown(SEG.say));
  if (!on) t.check(`${name} บอกเหตุผลที่ Rust ให้มา`, await t.says(SEG.line(want), why), [why, await t.shown(SEG.say)]);
};

async function one(t) {
  const [a, b] = await t.ids();
  await t.pick(0);
  await t.part("อัตโนมัติ", async () => {
    t.same("เริ่มที่อัตโนมัติ", await t.pressed(), ["auto"]);
    await lineRight(t, "ยังไม่ได้คาดเวลา", 0);
    const asked = await t.enc(() => window.__enc.segAsks.at(-1)),
      job = (await t.items())[0].job;
    t.check(
      "ถาม Rust ด้วยงานทั้งก้อนของเรื่องที่ตั้งอยู่",
      await t.enc((src) => window.__enc.segAsks.some((j) => j.src === src && j.spec && j.tracks), job.src),
      asked,
    );
  });
  await t.part("กดเปิด", async () => {
    await t.enc((est) => {
      window.__enc.queue.items[0].estimate = est;
      window.__enc.changed();
    }, SHORT);
    const before = (await t.items())[0];
    await t.by("on", 0);
    t.same("ปุ่มเปิดกดอยู่ปุ่มเดียว", await t.pressed(), ["on"]);
    t.check("บอกว่าจะแบ่ง ทำพร้อมกันกี่ท่อน", await t.says(SEG.line("on"), "พร้อมกัน 3 ท่อน"), await t.shown(SEG.say));
    t.check("บอกว่าไฟล์อาจใหญ่ขึ้นเล็กน้อย", await t.says(SEG.grow, "ไฟล์อาจใหญ่ขึ้นเล็กน้อย"));
    t.check("แถวขึ้นป้ายแบ่งท่อน", await t.says(SEG.hint(a), "แบ่งท่อน"), await t.shown(SEG.hint(a)));
    const [now, other] = await t.items();
    t.same("แก้เฉพาะเรื่องที่เลือก", other.job.segments, "auto");
    t.same("ค่าของภาพกับชุดเท่าเดิม", [now.job.spec, now.preset], [before.job.spec, before.preset]);
    t.check("ช่องแบ่งท่อนไม่ไปอยู่ในชุด", !JSON.stringify(now.job.spec).includes("segments"));
    t.check(
      "ขนาดที่คาดยังอยู่",
      await t.says(`[data-enc-row="${a}"] [data-enc-status]`, "3.82 GB"),
      await t.shown(`[data-enc-row="${a}"]`),
    );
    t.same("อีกเรื่องไม่มีป้าย", await t.shown(SEG.hint(b)), "");
    await t.shot("เลือกเปิด-1280");
  });
  await t.part("ทำทีละท่อน", async () => {
    await t.enc(() => (window.__enc.segTogether = 1));
    await t.by("off", 0);
    await t.by("on", 0);
    t.check("เครื่องทำได้ทีละท่อน ไม่เขียนว่าพร้อมกัน", await t.says(SEG.line("on"), "ทีละท่อน"), await t.shown(SEG.say));
  });
  await t.part("กดปิด", async () => {
    await t.by("off", 0);
    t.check("บอกว่าหยุดแล้วต้องเริ่มใหม่", await t.says(SEG.line("off"), "เริ่มใหม่ตั้งแต่ต้น"), await t.shown(SEG.say));
    t.check("ไม่มีป้ายในแถวและไม่บอกว่าไฟล์ใหญ่ขึ้น", (await t.gone(SEG.hint(a))) && (await t.gone(SEG.grow)));
  });
  await t.part("ถามไม่ถี่", async () => {
    const many = await t.enc(() => window.__enc.segAsks.length);
    await t.page.waitForTimeout(700);
    t.same("ค่าไม่เปลี่ยนแล้วไม่ถามซ้ำ", await t.enc(() => window.__enc.segAsks.length), many);
  });
  await t.part("กล่องอธิบาย", async () => {
    await t.page.click(`${SEG.sec} .infob`);
    await t.page.waitForSelector(".infotip");
    await t.poke("กล่องอธิบายแบ่งท่อน", ".infotip");
    t.check("อธิบายงานที่แบ่งไม่ได้", /การ์ดจอ/.test(await t.shown(".infotip")));
    await t.shot("กล่องอธิบาย");
    await t.page.keyboard.press("Escape");
  });
}

async function auto(t) {
  const [long, short] = await t.ids();
  await t.pick(0);
  await t.part("คาดว่าเกินหนึ่งชั่วโมง", async () => {
    await lineRight(t, "เรื่องยาว", 0);
    t.check("แถวขึ้นป้ายเอง ไม่ต้องกดอะไร", await t.has(SEG.hint(long)));
  });
  await t.part("คาดว่าไม่ถึงหนึ่งชั่วโมง", async () => {
    await t.pick(1);
    await lineRight(t, "เรื่องสั้น", 1);
    t.same("แถวไม่มีป้าย", await t.shown(SEG.hint(short)), "");
  });
}

/** แบ่งไม่ได้เพราะอะไร ทีละเหตุ */
async function cannot(t) {
  // เรื่องสุดท้ายสั่งแบ่งไว้ก่อนแล้วจึงแบ่งไม่ได้
  await t.enc(async () => {
    const S = window.__enc,
      last = S.queue.items.at(-1);
    S.segNo = { [last.job.src]: "ต้นฉบับเฟรมเรตไม่คงที่ จึงทำรวดเดียว" };
    await S.commands.venc_queue_set({ ids: [last.id], segments: "on" });
  });
  const list = await t.items();
  for (const [n, item] of list.entries())
    await t.part(`แบ่งไม่ได้ ${item.title}`, async () => {
      await t.pick(n);
      const { can, why } = await t.plan(n);
      t.check(`${item.title} ไฟล์เทสแบ่งไม่ได้จริง`, !can, why);
      await lineRight(t, item.title, n);
      const { on } = await t.ways();
      t.check(`${item.title} ปุ่มเปิดกดไม่ได้และบอกเหตุ`, on["ปิด"] && on["บอก"] === why, on);
      await t.page.click(SEG.by("on"), { force: true });
      await t.page.waitForTimeout(350);
      t.same(`${item.title} กดแล้วไม่เปลี่ยนงาน`, (await t.items())[n].job.segments, item.job.segments);
    });
  await t.part("สั่งแบ่งไว้แล้วกลายเป็นแบ่งไม่ได้", async () => {
    t.check("แถวบอกว่าแบ่งท่อนไม่ได้", await t.says(SEG.hint(list.at(-1).id), "แบ่งท่อนไม่ได้"));
    t.same("เรื่องที่ไม่ได้สั่ง ไม่ขึ้นป้าย", await t.shown(SEG.hint(list[0].id)), "");
  });
}

async function many(t) {
  await t.enc(() => {
    const S = window.__enc;
    S.segNo = { [S.queue.items[2].job.src]: "ต้นฉบับเฟรมเรตไม่คงที่ จึงทำรวดเดียว" };
  });
  const why = await t.enc(() => window.__enc.segmentPlan(window.__enc.queue.items[2].job).why);
  await t.part("ตั้งไว้คนละแบบ", async () => {
    await t.pick(0);
    await t.by("off", 0);
    await t.pick(0, 1, 2);
    t.same("ไม่มีปุ่มไหนกดอยู่", await t.pressed(), []);
  });
  await t.part("เปิดพร้อมกันสามเรื่อง", async () => {
    await t.by("on", 0, 1, 2);
    t.same("เรื่องที่ไม่ได้เลือกเท่าเดิม", (await t.items())[3].job.segments, "auto");
    t.check("นับเรื่องที่จะแบ่ง", await t.says(SEG.line("on"), "จะแบ่งท่อน 2 จาก 3 เรื่อง"), await t.shown(SEG.say));
    t.check(
      "บอกเหตุของเรื่องที่แบ่งไม่ได้พร้อมจำนวน",
      await t.says(SEG.line("cannot"), `1 เรื่อง ${why}`),
      await t.shown(SEG.say),
    );
    await t.shot("หลายเรื่อง", SEG.sec);
  });
  await t.part("ทั้งคิว", async () => {
    await t.page.keyboard.press("Escape");
    await t.by("off", 0, 1, 2, 3);
    t.check("บอกว่าทำรวดเดียวทุกเรื่อง", await t.says(SEG.line("off"), "ทำรวดเดียวทุกเรื่อง"), await t.shown(SEG.say));
  });
  await t.part("ถามไม่สำเร็จ", async () => {
    await t.enc(() => (window.__enc.segFail = "ไฟล์หาย"));
    await t.pick(0);
    await t.by("on", 0);
    t.check("บอกว่าเช็กไม่ได้ ไม่บอกว่าแบ่งไม่ได้", await t.has(SEG.line("unknown")), await t.shown(SEG.say));
    t.check("ยังกดเปิดได้", !(await t.ways()).on["ปิด"]);
  });
  await t.part("ยังไม่มีไฟล์", async () => {
    await t.load([]);
    const ways = Object.values(await t.ways());
    t.check(
      "ทุกปุ่มกดไม่ได้และบอกว่าต้องเพิ่มไฟล์ก่อน",
      ways.length === 3 && ways.every((w) => w["ปิด"] && /เพิ่มไฟล์/.test(w["บอก"])),
      ways,
    );
    t.same("ไม่มีปุ่มไหนกดอยู่", await t.pressed(), []);
  });
}

const filters = (f) => ({ spec: { picture: { short: 0, aspect: "", aspectFit: "", filters: f } } });
export const setScenes = [
  { name: "เรื่องเดียว", weight: 30, sim: { seed: [{ file: "main" }, { file: "hdr10" }] }, run: one },
  {
    name: "อัตโนมัติ",
    weight: 15,
    sim: {
      seed: [
        { file: "long", estimate: LONG },
        { file: "main", estimate: SHORT },
      ],
    },
    run: auto,
  },
  {
    name: "แบ่งไม่ได้",
    weight: 35,
    sim: {
      seed: [
        { file: "main", title: "จำกัดขนาด", preset: "web-social-10-mb" },
        { file: "hdr10", title: "การ์ดจอ", preset: "hardware-nvidia-h265" },
        { file: "main", title: "ลดนอยส์", ...filters({ noise: { kind: "hqdn3d", level: 2 } }) },
        { file: "vertical", title: "สั่งแบ่งไว้" },
      ],
    },
    run: cannot,
  },
  {
    name: "หลายเรื่อง",
    weight: 35,
    sim: { seed: [{ file: "main" }, { file: "hdr10" }, { file: "vertical" }, { file: "long" }] },
    run: many,
  },
];
