// ฉากเปิดจากแผ่น แบ่งไฟล์ ป้ายภาพ และหน้าตา (แผน encode ชั้น 5.3)
import { FILM, LOCKED, SERIES } from "./kit.mjs";
import { DISC } from "./names.mjs";

const PAGE = "[data-encodepage]",
  dropFiles = (t, paths) =>
    t.enc((paths) => {
      for (const type of ["enter", "drop"])
        window.__emit(`tauri://drag-${type}`, { paths, position: { x: 500, y: 400 } });
    }, paths);
/** ช่องไฟที่ตาเห็นระหว่างไอคอนเตือนกับตัวหนังสือที่ตามมา หน่วยเป็นจุดของหน้าจอ */
const iconGap = (t, sel) =>
  t.page
    .locator(sel)
    .first()
    .evaluate((el) => {
      const icon = el.querySelector("svg").getBoundingClientRect(),
        text = document.createRange();
      text.selectNodeContents(el.querySelector("svg").nextSibling);
      return Math.round(text.getClientRects()[0].left - icon.right);
    });
/** เลือกในดรอปดาวน์ของแถวหนึ่ง */
const choose = async (t, row, text) => {
  await t.page.click(`[data-enc-out="${row}"] .dd`);
  await t.page.locator('.menu[role="listbox"] [role="option"]', { hasText: text }).first().click();
};

const film = {
  name: "แผ่นหนัง",
  weight: 20,
  sim: { seed: [] },
  async run(t) {
    await t.part("เลือกแล้วคัดลอก", async () => {
      await t.insert(FILM);
      t.check("อ่านแผ่นแล้วขึ้นรายชื่อเรื่อง", await t.has(DISC.state("list")));
      t.same("เลือกเรื่องยาวสุดเรื่องเดียวให้ก่อน", await t.picks(), [800]);
      const rows = await t.shown(DISC.title());
      t.check(
        "แถวบอกความยาว บท ภาพ และภาษา",
        /1 ชั่วโมง 58 นาที/.test(rows[0]) &&
          /12 บท/.test(rows[0]) &&
          /1920 × 1080/.test(rows[0]) &&
          /อังกฤษ.*ญี่ปุ่น.*ไทย/.test(rows[0]),
        rows,
      );
      t.check("เสียงที่แผ่นไม่บอกภาษาพูดตรง ๆ", /ไม่บอกภาษา/.test(rows[2]) && /ไม่มีซับ/.test(rows[2]), rows[2]);
      t.check("บอกว่ามีคลิปสั้นที่ไม่แสดง", await t.says("[data-disc-short]", "31"));
      t.check("แผ่นที่เปิดได้ครบ ไม่ขึ้นคำเตือน", !(await t.page.locator("[data-disc-broken], [data-disc-over]").count()));
      t.same("ชื่อไฟล์มาจากชื่อแผ่น", await t.page.inputValue(DISC.name), "SOME MOVIE");
      await t.shot("รายชื่อเรื่อง");
      await t.rename("หนังดี");
      await t.page.click(DISC.go);
      t.check("เสร็จแล้วหน้าต่างปิด", await t.gone(DISC.dlg));
      const [pick] = await t.copies();
      t.same("ส่งเรื่อง ชื่อ และโฟลเดอร์ที่ตั้งไว้", pick, {
        path: FILM,
        title: 800,
        seconds: 7080,
        dir: "D:\\Medikammer Encode",
        name: "หนังดี",
      });
      t.same(
        "ไฟล์ที่คัดลอกเข้าคิวเอง",
        (await t.items()).map((i) => i.job.src),
        ["D:\\Medikammer Encode\\หนังดี.mkv"],
      );
    });
    await t.part("แผ่นที่เข้ารหัส", async () => {
      await t.insert(LOCKED);
      t.check("บอกว่าไม่ถอดให้", await t.says(DISC.bad, "เข้ารหัสกันสำเนา"));
      t.check("เริ่มไม่ได้และบอกเหตุ", (await t.page.getAttribute(DISC.go, "aria-disabled")) === "true");
      await t.shot("แผ่นเข้ารหัส");
      await t.insert(FILM);
      t.check("เลือกแผ่นอื่นต่อได้เลย", await t.has(DISC.state("list")));
    });
  },
};

const series = {
  name: "แผ่นซีรีส์",
  weight: 20,
  sim: { seed: [] },
  async run(t) {
    await t.part("ทุกตอน", async () => {
      await dropFiles(t, [SERIES]);
      t.check("ลากไฟล์ ISO มาวางแล้วเปิดหน้าต่างเลือกเรื่อง ไม่เข้าคิวทั้งแผ่น", await t.has(DISC.state("list")));
      t.check("บอกเรื่องที่เปิดไม่ได้", await t.says("[data-disc-broken]", "เปิดไม่ได้ 2 เรื่อง"));
      t.check("บอกเรื่องที่เกินจำนวนที่แสดง", await t.says("[data-disc-over]", "อีก 3 เรื่อง"));
      t.same("ไอคอนเตือนห่างจากข้อความ", await iconGap(t, "[data-disc-broken]"), 6);
      await t.shot("เรื่องที่ไม่ได้แสดง");
      t.same("เลือกทุกตอนให้", (await t.picks()).sort(), [1, 2, 3, 4]);
      await t.page.click(DISC.title(4));
      await t.page.click(DISC.go);
      await t.gone(DISC.dlg);
      const names = (await t.copies()).map((c) => [c.title, c.name]);
      t.same("คัดลอกตามลำดับในแผ่น ต่อเลขท้ายชื่อ", names, [
        [1, "ซีรีส์ 01"],
        [2, "ซีรีส์ 02"],
        [3, "ซีรีส์ 03"],
      ]);
      t.same("เข้าคิวครบทุกตอน", (await t.items()).length, 3);
    });
    await t.part("แผ่นมีรอย", async () => {
      await t.enc(() => (window.__enc.discScar = 1));
      await t.insert(SERIES, DISC.iso);
      await t.has(DISC.state("list"));
      const before = (await t.items()).length;
      await t.rename("มีรอย");
      await t.page.click(DISC.go);
      t.check("บอกว่าเรื่องไหนมีจุดเสีย หน้าต่างยังเปิด", await t.says("[data-disc-warned]", "มีรอย 01"));
      t.same("ไอคอนเตือนห่างจากข้อความ แผ่นมีรอย", await iconGap(t, "[data-disc-warned]"), 6);
      await t.shot("แผ่นมีรอย");
      t.same("ทุกตอนยังเข้าคิว", (await t.items()).length, before + 4);
      await t.enc(() => (window.__enc.discScar = null));
      await t.page.keyboard.press("Escape");
      await t.gone(DISC.dlg);
    });
    await t.part("ตอนหนึ่งอ่านไม่ได้", async () => {
      await t.enc(() => (window.__enc.discFail = 2));
      await t.insert(SERIES, DISC.iso);
      await t.has(DISC.state("list"));
      await t.rename("รอบสอง");
      await t.page.click(DISC.go);
      t.check("บอกว่าล้มเพราะอะไร หน้าต่างยังเปิด", await t.says(DISC.failed, "อ่านไม่ได้บางช่วง"));
      t.same("ชื่อใหม่ใช้กับทุกตอน", (await t.copies()).at(-1).name, "รอบสอง 02");
      t.same("ตอนที่เสร็จก่อนล้มยังเข้าคิว", (await t.items()).length, 8);
    });
  },
};

const stopping = {
  name: "หยุดกลางทาง",
  weight: 10,
  sim: { seed: [], discHold: 40 },
  async run(t) {
    await t.part("หยุด", async () => {
      await t.insert(FILM);
      await t.has(DISC.state("list"));
      await t.page.click(DISC.go);
      t.check("บอกว่าถึงไหนแล้ว", await t.says(DISC.step, "40%"));
      await t.shot("กำลังคัดลอก");
      await t.page.keyboard.press("Escape");
      t.check("ปิดหน้าต่างระหว่างคัดลอกไม่ได้", (await t.page.locator(DISC.dlg).count()) === 1);
      await t.page.click(DISC.stop);
      t.check(
        "หยุดแล้วเลือกใหม่ได้ ไม่ขึ้นข้อผิดพลาด",
        (await t.gone(DISC.step)) && !(await t.page.locator(DISC.failed).count()),
      );
      t.same("ไม่มีไฟล์เข้าคิว", (await t.items()).length, 0);
    });
  },
};

const out = {
  name: "แบ่งไฟล์กับป้ายภาพ",
  weight: 20,
  sim: { seed: [{ file: "stereo" }, { file: "main" }] },
  async run(t) {
    const job = async (n) => (await t.items())[n].job;
    await t.part("ป้ายภาพ", async () => {
      await t.pick(0);
      t.check("บอกป้ายของต้นฉบับ", await t.says('[data-enc-out="view"]', "ตามต้นฉบับ สามมิติ ซ้ายขวา"));
      await choose(t, "view", "360 องศา สามมิติ บนล่าง");
      t.check("ตั้งแล้วลงเรื่องที่เลือก", await t.until(() => window.__enc.queue.items[0].job.view === "360tab"));
      t.check("เรื่องอื่นไม่เปลี่ยน", !(await job(1)).view, (await job(1)).view);
      await choose(t, "view", "ไม่มีป้าย");
      t.check("เอาป้ายออกได้", await t.until(() => window.__enc.queue.items[0].job.view === "none"));
      await choose(t, "view", "ตามต้นฉบับ");
      t.check("กลับไปตามต้นฉบับได้", await t.until(() => window.__enc.queue.items[0].job.view === ""));
    });
    await t.part("แบ่งไฟล์", async () => {
      await choose(t, "split", "4 GB");
      t.check("ตั้งขนาดแล้วลงค่าของเรื่อง", await t.until(() => window.__enc.queue.items[0].job.spec.splitMb === 4000));
      await choose(t, "split", "กำหนดเอง");
      const box = "[data-enc-splitmb]";
      await t.page.fill(box, "1234");
      await t.page.keyboard.press("Enter");
      t.check("พิมพ์ขนาดเองได้", await t.until(() => window.__enc.queue.items[0].job.spec.splitMb === 1234));
      await t.shot("แบ่งไฟล์กับป้ายภาพ");
      await choose(t, "split", "ไฟล์เดียว");
      t.check("กลับเป็นไฟล์เดียว ช่องพิมพ์หายไป", await t.gone(box));
    });
    await t.part("กล่องที่จดไม่ได้", async () => {
      await choose(t, "container", "MP4");
      t.check("MP4 ไม่มีแถวแบ่งไฟล์", await t.gone('[data-enc-out="split"]'));
      await t.page.click('[data-enc-out="view"] .dd');
      const off = await t.enc(() =>
        [...document.querySelectorAll('.menu[role="listbox"] [role="option"][aria-disabled="true"]')].map((e) =>
          e.innerText.replace(/[\u200b\u2060]/g, "").trim(),
        ),
      );
      t.check("แบบตาขวาก่อนเลือกไม่ได้สองแบบ", off.length === 2 && off.every((x) => x.includes("ตาขวาก่อน")), off);
      await t.page.keyboard.press("Escape");
    });
    await t.part("เสร็จแล้วบอกจำนวนไฟล์", async () => {
      await t.enc(() => {
        const S = window.__enc,
          it = S.queue.items[1];
        it.state = "done";
        it.result = {
          path: "D:\\ก-001.mkv",
          size: 4e9,
          rest: [{ path: "D:\\ก-002.mkv", size: 1e9 }],
          srcSize: 10e9,
          duration: 60,
          frames: 1440,
          damaged: false,
          took: 60,
          commands: [],
          encoder: "x265",
          notes: [],
        };
        S.changed();
      });
      t.check("แถวบอกว่าแบ่งเป็นกี่ไฟล์", await t.says("[data-enc-pieces]", "2 ไฟล์"));
      t.check("ขนาดที่ลดลงคิดจากทุกไฟล์", await t.says("[data-enc-saved]", "50%"));
    });
  },
};

const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone ? "มืด" : "สว่าง"}`,
  weight: 15,
  sim: { tone: tone ?? null, seed: [{ file: "stereo" }] },
  async run(t) {
    const label = `${w}-${tone ? "มืด" : "สว่าง"}`;
    await t.page.setViewportSize({ width: w, height: h });
    await t.part("แผงขวา", async () => {
      await t.pick(0);
      await choose(t, "split", "กำหนดเอง");
      await t.page.locator('[data-enc-out="view"]').scrollIntoViewIfNeeded();
      await t.layout(`แผงขวา ${label}`, PAGE);
      await t.icons(`แผงขวา ${label}`, PAGE, '[data-enc-out="split"] dt, [data-enc-out="view"] dt, [data-disc-open]');
      await t.shot(`แผงขวา-${label}`);
    });
    await t.part("หน้าต่าง", async () => {
      await t.insert(SERIES);
      await t.has(DISC.state("list"));
      await t.layout(`หน้าต่างแผ่น ${label}`, ".dlg");
      await t.icons(`หน้าต่างแผ่น ${label}`, ".dlg", `${DISC.folder}, ${DISC.iso}, ${DISC.go}`);
      const lefts = await t.enc(() =>
        [...document.querySelectorAll("[data-disc-title] .enc-drive-n")].map((e) =>
          Math.round(e.getBoundingClientRect().left),
        ),
      );
      t.check(`ข้อมูลทุกแถวเริ่มตรงกัน ${label}`, new Set(lefts).size === 1, lefts);
      await t.shot(`หน้าต่างแผ่น-${label}`);
    });
    await t.part("ที่อยู่ยาว", async () => {
      const long = `D:\\${"โฟลเดอร์ที่ชื่อยาวมาก\\".repeat(6)}แผ่น.iso`;
      await t.enc(([long, from]) => (window.__enc.discs[long] = window.__enc.discs[from]), [long, SERIES]);
      await t.insert(long);
      await t.says("[data-disc-path]", long);
      const tall = await t.enc(() => document.querySelector("[data-disc-path]").getBoundingClientRect().height);
      t.check(`ที่อยู่ของแผ่นยาวแค่ไหนก็บรรทัดเดียว ${label}`, tall > 0 && tall < 34, tall);
    });
  },
});

export const scenes = [
  film,
  series,
  stopping,
  out,
  look({ w: 1280, h: 800 }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440 }),
  look({ w: 2560, h: 1440, tone: "night" }),
];
