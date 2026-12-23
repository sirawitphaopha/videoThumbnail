// ฉากชุดตั้งต้น เลือกครบทุกชุดแล้วเทียบบรรทัดสรุปกับข้อมูลจริง (BUGS ข้อ 1069 · รายงานข้อ 12.13 18.2.2 18.6.5)
import { MENU } from "./kit.mjs";
import { PRESETS, TABLE } from "./sim.mjs";

const OPTIONS = `${MENU} [role="option"]`;
const pickRow = (t) => t.tap("[data-enc-row] [data-enc-title]");

async function menu(t) {
  await t.part("ดรอปดาวน์ชุดตั้งต้น", async () => {
    await t.openMenu("[data-enc-preset]");
    const groups = await t.page.locator(`${MENU} .ddgroup`).allInnerTexts(),
      options = t.page.locator(OPTIONS);
    t.same("ชุดตั้งต้นครบแปดกลุ่มเรียงตามข้อมูล", groups, [...new Set(PRESETS.map((p) => p.group))]);
    t.same("ชุดตั้งต้นครบทุกชุด", await options.count(), PRESETS.length);
    await t.poke("รายการชุดตั้งต้น", MENU);
    await t.layout("รายการชุดตั้งต้น", MENU);
    await t.shot("กาง-ชุดตั้งต้น");
    await t.page.locator(`${MENU} [data-ddsearch]`).fill("ProRes");
    t.same("ค้นคำว่า ProRes เหลือสี่ชุด", await options.count(), PRESETS.filter((p) => /ProRes/.test(p.name)).length);
    await t.page.keyboard.press("Escape");
  });
  await t.part("ชุดแนวตั้งกับข้อจำกัดของเว็บ", async () => {
    await pickRow(t);
    await t.choose("[data-enc-preset]", "TikTok");
    t.check(
      "หนัง 1080p กับชุดแนวตั้ง บอกขนาดจริง 606 × 1080",
      await t.reads('[data-enc-out="size"]', /606\s*×\s*1080/),
      await t.text('[data-enc-out="size"]'),
    );
    t.check("เตือนว่าเฟรมเรตต่ำกว่าที่เว็บต้องการ", await t.reads("[data-enc-problems]", /Instagram Reels.*30 fps/));
    await t.load([{ file: "long", preset: "web-tiktok-reels-shorts-9x16" }]);
    await pickRow(t);
    t.check("เตือนว่ายาวเกินที่เว็บรับ", await t.reads("[data-enc-problems]", /YouTube Shorts.*3 นาที/));
  });
  await t.part("ชุดจำกัดขนาดเอาเสียงแทร็กเดียว", async () => {
    const kept = (n) =>
      window.__enc.queue.items[0].job.tracks.filter((p) => !p.keep).length === n &&
      document.querySelectorAll('[data-enc-audio][data-mode="none"]').length === n;
    await t.load([{ file: "main" }]);
    await pickRow(t);
    await t.choose("[data-enc-preset]", "Social 10 MB");
    t.check("เลือกชุดจำกัดขนาดแล้วเหลือเสียงแทร็กแรก บนจอตรงกัน", await t.until(kept, 1));
    await t.choose("[data-enc-preset]", "H.264 Film");
    t.check("กลับไปชุดอื่น เสียงกลับมาครบทุกแทร็ก", await t.until(kept, 0));
  });
}

/** บรรทัดสรุปของชุดหนึ่งผิดตรงไหนบ้าง */
function wrongIn(p, shown, mode, size) {
  const { video, container, audio } = p.spec,
    codec = TABLE.codecs.find((c) => c.id === video.encoder),
    box = TABLE.containers.find((c) => c.id === container),
    want = {
      container: box.label,
      video: codec.format,
      // lossless ใช้บิตเท่าต้นฉบับ ไฟล์เทสเป็น 8 บิต
      bits: `${video.bits || 8} บิต`,
      size: `${size.w} × ${size.h}`,
      // ชุดจำกัดขนาดเอาเสียงแทร็กเดียว ไฟล์เทสมีสองแทร็ก
      audio: audio.mode === "copy" ? "คัดลอก 2 แทร็ก" : video.rate.mode === "size" ? "kbps" : "2 แทร็ก",
    };
  return [
    ...Object.entries(want).flatMap(([k, v]) => (shown[k]?.includes(v) ? [] : [`${k} ขึ้นว่า ${shown[k]} ต้องมี ${v}`])),
    ...(mode === video.rate.mode ? [] : [`คุณภาพเป็นแบบ ${mode} ต้องเป็น ${video.rate.mode}`]),
  ];
}

/** เลือกทีละชุด · แบ่งเป็นหลายฉากรันพร้อมกัน part คือส่วนที่เท่าไหร่จาก of */
const each = (part, of) => async (t) => {
  const mine = PRESETS.filter((_, i) => i % of === part),
    wrong = [];
  await t.part("เลือกทุกชุด", async () => {
    await pickRow(t);
    for (const p of mine) {
      await t.openMenu("[data-enc-preset]");
      await t.page.locator(OPTIONS).nth(PRESETS.indexOf(p)).click();
      const sent = await t.until((id) => window.__enc.queue.items[0].preset === id, p.id);
      const { shown, mode, size, bad } = await t.enc(() => {
        const [{ job, source }] = window.__enc.queue.items,
          rows = [...document.querySelectorAll("[data-enc-out]")];
        return {
          shown: Object.fromEntries(
            rows.map((r) => [
              r.dataset.encOut,
              window.__see.said(`[data-enc-out="${r.dataset.encOut}"] [data-enc-new]`),
            ]),
          ),
          mode: document.querySelector("[data-enc-quality]").dataset.mode,
          size: window.__enc.outSize(job.spec, source),
          bad: window.__measure.layout("[data-encodepage]").flatMap(([name, list]) => list.map((x) => `${name} ${x}`)),
        };
      });
      wrong.push(
        ...[...(sent ? [] : ["ค่าไม่ถึงคิว"]), ...wrongIn(p, shown, mode, size), ...bad].map((w) => `${p.name} ${w}`),
      );
    }
  });
  t.check(`เลือก ${mine.length} ชุดจาก ${PRESETS.length} ชุด ค่าถึงคิว สรุปตรงกับข้อมูล หน้าไม่แตก`, !wrong.length, {
    ผิด: wrong.length,
    เช่น: wrong.slice(0, 6),
  });
};

/** ปุ่มเปิดหน้าต่างตั้งค่าละเอียดสองจุด ข้างในมีตัวตรวจของตัวเอง (check-encode-adv.mjs) */
const adv = async (t) => {
  const WIN = "[data-encadv][data-ready]";
  await t.page.locator("[data-enc-row] [data-enc-title]").click();
  t.check("ชุดของโปรแกรมไม่มีปุ่มแก้ชุด", (await t.count("[data-enc-adv-preset]")) === 0);
  await t.tap("[data-enc-adv]");
  await t.page.waitForSelector(WIN);
  await t.page.keyboard.press("Escape");
  await t.page.waitForSelector(WIN, { state: "detached" });
  t.check("เปิดจากหัวข้อคุณภาพแล้วปิด คิวไม่เปลี่ยน", !(await t.calls("venc_queue_set")).length);
  await t.choose("[data-enc-preset]", "ชุดของบ้าน");
  await t.tap("[data-enc-adv-preset]");
  await t.page.waitForSelector(`${WIN}[data-for="preset"]`);
  t.check("เปิดจากหัวข้อชุด บอกชื่อชุดที่กำลังแก้", /ชุดของบ้าน/.test(await t.text(".dlg:has([data-encadv])")));
  await t.page.keyboard.press("Escape");
};

const PARTS = 4;
export const presetScenes = [
  ...Array.from({ length: PARTS }, (_, i) => ({
    name: `ชุดตั้งต้นส่วนที่ ${i + 1}`,
    run: each(i, PARTS),
    sim: { seed: [{ file: "main" }] },
  })),
  { name: "รายการชุดตั้งต้น", run: menu, sim: { seed: [{ file: "main" }] } },
  {
    name: "เปิดตั้งค่าละเอียด",
    run: adv,
    sim: { seed: [{ file: "main" }], mine: [{ id: "home", name: "ชุดของบ้าน", spec: PRESETS[0].spec }] },
  },
];
