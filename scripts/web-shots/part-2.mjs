// part-2 · ส่วนหนึ่งของ web-shots.mjs บรรทัด 113 ถึง 423 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี รายการภาพ
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { IMG_MOVIE, MOVIE, SONG, SUB_MOVIE, call, click, clickText, drop, nav, waitSel } from "./part-1.mjs";

// ---------------------------------------------------------------- รายการภาพ
// แต่ละภาพเริ่มจากหน้าต่างใหม่ ข้อมูลตัวอย่างชุดเดิม ไม่มีค่าที่จำในเครื่องค้างจากภาพก่อน
const SHOTS = [
  // ขั้น 0.5 ชั้นวาง ใส่โปสเตอร์ จับคู่ปก ตั้งค่า
  ["ชั้นวาง-ปก", async () => {}],
  [
    "ชั้นวาง-ตาราง",
    async (p) => {
      await clickText(p, "ตาราง");
    },
  ],
  [
    "ชั้นวาง-แผงขวา",
    async (p) => {
      await click(p, ".shelf .card, [data-movie]");
    },
  ],
  [
    "ชั้นวาง-ปกนอน-เล็ก",
    async (p) => {
      await clickText(p, "ปกนอน");
      await clickText(p, "เล็ก");
    },
  ],
  [
    "ใส่โปสเตอร์",
    async (p) => {
      await nav(p, "ใส่โปสเตอร์");
    },
  ],
  [
    "จับคู่ปก",
    async (p) => {
      await nav(p, "จับคู่ปก");
    },
  ],
  [
    "จับคู่ปก-กระดาน",
    async (p) => {
      await nav(p, "จับคู่ปก");
      await p.waitForTimeout(400);
      await click(p, "[data-link-goboard]");
    },
  ],
  ...[
    ["folders", "โฟลเดอร์หนัง"],
    ["shelf", "ชั้นวาง"],
    ["tone", "โทนสี"],
    ["player", "เปิดเล่นหนัง"],
    ["poster", "ใส่โปสเตอร์"],
    ["link", "เก็บรูปที่จับคู่"],
    ["av", "เสียงและซับ"],
    ["check", "ตรวจไฟล์"],
    ["graph", "กราฟเสียง"],
    ["tools", "เครื่องมือเบื้องหลัง"],
    ["encoders", "ตัวแปลงเสียง"],
    ["log", "บันทึกการใช้งาน"],
    ["name", "ชื่อ"],
    ["types", "ชนิดไฟล์"],
    ["thanks", "ขอบคุณ"],
    ["lines", "บรรทัดโค้ด"],
  ].map(([id, th]) => [
    `ตั้งค่า-${th}`,
    async (p) => {
      await nav(p, "ตั้งค่า");
      await waitSel(p, `[data-setnav=${id}]`);
      await click(p, `[data-setnav=${id}]`);
    },
  ]),
  [
    "เมนูพับ",
    async (p) => {
      await clickText(p, "ย่อเมนู");
    },
  ],
  [
    "ข้อมูลไฟล์",
    async (p) => {
      await click(p, ".shelf .card, [data-movie]");
      await p.waitForTimeout(300);
      await clickText(p, "MediaInfo", "[data-detail] button");
    },
  ],
  [
    "โทนกลางคืน-ชั้นวาง",
    async (p) => {
      await nav(p, "ตั้งค่า");
      await p.waitForTimeout(300);
      await waitSel(p, "[data-setnav=tone]");
      await click(p, "[data-setnav=tone]");
      await p.waitForTimeout(200);
      await p.evaluate(() => document.querySelector("[data-tone=night], [data-tone*=night]")?.click());
      await p.waitForTimeout(300);
      await nav(p, "ชั้นวางหนัง");
    },
  ],
  // ขั้น 0.6 กราฟเสียง
  ...[
    ["รูปคลื่น", "wave"],
    ["ความดัง", "loud"],
    ["ความถี่", "spek"],
    ["ความถี่เฉลี่ย", "psd"],
  ].map(([th, v]) => [
    `กราฟเสียง-${th}`,
    async (p) => {
      await nav(p, "กราฟเสียง");
      await p.waitForTimeout(300);
      await drop(p, MOVIE);
      await waitSel(p, "[data-plot]");
      await p.waitForTimeout(600);
      await click(p, `.agviews [data-view=${v}]`);
      await p.waitForTimeout(900);
    },
  ]),
  [
    "กราฟเสียง-เพลงสเตอริโอ",
    async (p) => {
      await nav(p, "กราฟเสียง");
      await p.waitForTimeout(300);
      await drop(p, SONG);
      await waitSel(p, "[data-plot]");
      await p.waitForTimeout(900);
    },
  ],
  [
    "กราฟเสียง-หน้าแรก",
    async (p) => {
      await nav(p, "กราฟเสียง");
    },
  ],
  [
    "กราฟเสียง-แปลงเสียง",
    async (p) => {
      await nav(p, "กราฟเสียง");
      await p.waitForTimeout(300);
      await click(p, "[data-gmode=convert]");
    },
  ],
  // ขั้น 0.7 เสียงและซับ บิตเรต MediaInfo ตรวจไฟล์ ใส่โปสเตอร์ที่มีไฟล์
  [
    "เสียงและซับ-หน้าแรก",
    async (p) => {
      await nav(p, "เสียงและซับ");
    },
  ],
  [
    "เสียงและซับ-หนัง",
    async (p) => {
      await nav(p, "เสียงและซับ");
      await p.waitForTimeout(300);
      await drop(p, MOVIE);
      await p.waitForTimeout(1500);
    },
  ],
  [
    "เสียงและซับ-ตั้งค่าแทร็ก",
    async (p) => {
      await nav(p, "เสียงและซับ");
      await p.waitForTimeout(300);
      await drop(p, MOVIE);
      await p.waitForTimeout(1500);
      await p.evaluate(() => {
        const r = [...document.querySelectorAll("[data-trk]")].find((x) => x.innerText.includes("E-AC-3"));
        if (!r) throw new Error("ไม่เจอแถว E-AC-3");
        r.click();
      });
      await waitSel(p, "[data-track-detail], .trk.sel");
    },
  ], // เดิมหาแถวด้วย tr ที่ไม่มีในหน้า ภาพนี้จึงซ้ำกับ เสียงและซับ-หนัง (ผู้ช่วยตรวจทานขั้น 13.5)
  [
    "เสียงและซับ-แยกออก",
    async (p) => {
      await nav(p, "เสียงและซับ");
      await p.waitForTimeout(300);
      await drop(p, MOVIE);
      await p.waitForTimeout(1500);
      await clickText(p, "แยกออกจากหนัง");
    },
  ],
  [
    "บิตเรต-หน้าแรก",
    async (p) => {
      await nav(p, "บิตเรต");
    },
  ],
  [
    "บิตเรต-กราฟ",
    async (p) => {
      await nav(p, "บิตเรต");
      await p.waitForTimeout(300);
      await p.evaluate((x) => {
        window.__pickNext = x;
      }, MOVIE);
      await clickText(p, "เลือกไฟล์จากเครื่อง");
      await p.waitForFunction(() => window.__brDone === true, null, { timeout: 15000 });
    },
  ],
  [
    "บิตเรต-แบบเดิม",
    async (p) => {
      await nav(p, "บิตเรต");
      await p.waitForTimeout(300);
      await p.evaluate((x) => {
        window.__pickNext = x;
      }, MOVIE);
      await clickText(p, "เลือกไฟล์จากเครื่อง");
      await p.waitForFunction(() => window.__brDone === true, null, { timeout: 15000 });
      await clickText(p, "แบบ Bitrate Viewer");
      await p.waitForFunction(() => window.__brDone === true, null, { timeout: 15000 });
    },
  ],
  [
    "MediaInfo",
    async (p) => {
      await nav(p, "MediaInfo");
      await p.waitForTimeout(300);
      await drop(p, MOVIE);
      await p.waitForTimeout(1200);
    },
  ],
  [
    "ตรวจไฟล์",
    async (p) => {
      await nav(p, "ตรวจไฟล์");
    },
  ],
  [
    "ใส่โปสเตอร์-หนัง",
    async (p) => {
      await nav(p, "ใส่โปสเตอร์");
      await p.waitForTimeout(300);
      await drop(p, MOVIE);
      await p.waitForTimeout(1200);
    },
  ],
  // ขั้น 0.8 ซับไตเติล หน้าแก้ซับ ซับรูป OCR
  [
    "ซับไตเติล-หน้าแรก",
    async (p) => {
      await nav(p, "ซับไตเติล");
    },
  ],
  [
    "ซับไตเติล-แก้ซับ",
    async (p) => {
      await nav(p, "ซับไตเติล");
      await p.waitForTimeout(300);
      await call(p, "__subOpen", SUB_MOVIE);
      await p.waitForTimeout(2500);
    },
  ],
  [
    "ซับไตเติล-notepad",
    async (p) => {
      await nav(p, "ซับไตเติล");
      await p.waitForTimeout(300);
      await call(p, "__subOpen", SUB_MOVIE);
      await p.waitForTimeout(2500);
      await clickText(p, "แบบ notepad");
      await p.waitForTimeout(500);
    },
  ],
  [
    "ซับไตเติล-ซ่อนภาพและเสียง",
    async (p) => {
      await nav(p, "ซับไตเติล");
      await p.waitForTimeout(300);
      await call(p, "__subOpen", SUB_MOVIE);
      await p.waitForTimeout(2500);
      await clickText(p, "ซ่อนภาพและเสียง");
      await p.waitForTimeout(500);
    },
  ],
  [
    "ซับรูป-ดูซับ",
    async (p) => {
      await nav(p, "ซับไตเติล");
      await p.waitForTimeout(300);
      await call(p, "__subOpen", IMG_MOVIE);
      await p.waitForTimeout(2500);
    },
  ],
  [
    "ซับรูป-แปลงซับภาพ",
    async (p) => {
      await nav(p, "ซับไตเติล");
      await p.waitForTimeout(300);
      await call(p, "__subOpen", IMG_MOVIE);
      await p.waitForTimeout(2500);
      await clickText(p, "แปลงซับภาพ");
      await p.waitForTimeout(800);
    },
  ],
  [
    "OCR",
    async (p) => {
      await openOcr(p);
    },
  ],
];
async function openOcr(p) {
  await nav(p, "ซับไตเติล");
  await p.waitForTimeout(300);
  await call(p, "__subOpen", IMG_MOVIE);
  await p.waitForTimeout(2500);
  await clickText(p, "ดูซับ");
  await p.waitForTimeout(300);
  await clickText(p, "OCR เป็นตัวหนังสือ", "button,[role=option],li");
  await p.waitForTimeout(2500);
}

export { SHOTS, openOcr };
