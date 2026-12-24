// ฉากวัดหน้าตาของหัวข้อตัวเข้ารหัสกับช่องเลือกตัว สองขนาดจอ สองโทน ทุกสภาพของแถวพร้อมกัน (แผน encode ชั้น 3.2 · BUGS ข้อ 1073)
import { EX } from "./kit.mjs";

const ALL = ["x264", "x264mod", "x265", "x265mod", "svt", "svtHdr", "aom", "rav1e", "longPath"];
const NEED = `${EX.name}, ${EX.badge}, ${EX.why}`;

const look = ({ w, h, tone }) => ({
  name: `หน้าตา ${w} ${tone === "night" ? "มืด" : "สว่าง"}`,
  weight: 30,
  sim: {
    exes: ALL,
    exeDefault: { x265: "x265mod" },
    tone: tone === "night" ? "night" : null,
    seed: [{ file: "main" }],
  },
  async run(t) {
    const label = `${w}-${tone === "night" ? "มืด" : "สว่าง"}`;
    await t.page.setViewportSize({ width: w, height: h });
    await t.enc(() => {
      window.__enc.exeGone("x264");
      window.__enc.exeSwap("svt");
    });
    await t.part("หัวข้อตัวเข้ารหัส", async () => {
      await t.settings();
      t.check("แถวครบทุกตัว", await t.until((n) => document.querySelectorAll("[data-ex]").length === n, ALL.length + 6));
      await t.layout("ตารางตัวเข้ารหัส", EX.list);
      await t.icons("ตารางตัวเข้ารหัส", EX.list, NEED);
      const paths = (await t.truth()).filter((x) => x.exe.id);
      for (const { exe } of paths) {
        await t.page.locator(`${EX.row(exe.id)} ${EX.path}`).scrollIntoViewIfNeeded();
        t.same(`ที่อยู่ของ ${exe.id} เห็นชื่อไฟล์`, await t.path(`${EX.row(exe.id)} ${EX.path}`, exe.path), "");
      }
      // ตารางยาวกว่าจอ ยืดหน้าต่างให้เห็นครบทุกแถวในภาพเดียว
      await t.page.setViewportSize({ width: w, height: 2000 });
      await t.shot(`ตั้งค่า-${label}`, EX.list);
      await t.page.setViewportSize({ width: w, height: h });
    });
    await t.part("ช่องเลือกตัว", async () => {
      await t.encodePage();
      await t.open(0);
      const { x, width } = await t.page.locator(EX.pick).boundingBox();
      t.check("ช่องเลือกตัวอยู่ในหน้าต่าง", x >= 0 && x + width <= w, { x, width });
      await t.layout("หน้าต่างตั้งค่าละเอียด", ".dlg:has([data-encadv])");
      await t.choices();
      await t.poke("รายการตัวเข้ารหัส", ".menu[role=listbox]");
      await t.shot(`ช่องเลือก-${label}`);
    });
  },
});

export const lookScenes = [
  look({ w: 1280, h: 800, tone: "pink" }),
  look({ w: 1280, h: 800, tone: "night" }),
  look({ w: 2560, h: 1440, tone: "pink" }),
];
