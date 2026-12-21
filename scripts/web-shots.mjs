// ระบบจำลองหน้าโปรแกรมบนเว็บ ถ่ายภาพทุกหน้าทุกสภาพ (แผนแบ่งไฟล์ขั้น 0 · BUGS ข้อ 153 · docs/PLAN-2026-11-22-แบ่งไฟล์.md)
// พี่กันสั่ง 22 พ.ย. 2569 "เอาแบบเธอสร้างระบบจำลองหน้าโปรแกรมแยกออกมาเหมือนเว็บได้ไหม เอาไว้เทส ถ่ายรูป"
// ใช้ได้ทั้งบนเครื่องคลาวด์ (Linux มี Chromium กับ Playwright ติดมา) และบนคอมพี่กัน ไม่ต้องเปิดโปรแกรมจริง
//
// ใช้:  node scripts/web-shots.mjs <โฟลเดอร์ภาพ> [ชื่อภาพ,ชื่อภาพ]
//       ไม่มีเซิร์ฟเวอร์ 1420 เปิดอยู่ สคริปต์เปิด vite เองแล้วปิดตอนจบ
//       เทียบสองชุดด้วย node scripts/web-diff.mjs <ชุดก่อน> <ชุดหลัง>
//
// หน้าที่ถ่ายคือหน้าจอจริงของโปรแกรม (src/main.tsx) ใน docs/mockups/theme-live-app.html ที่แทนฝั่ง Rust ด้วยข้อมูลตัวอย่าง
// ภาพจึงพิสูจน์เฉพาะหน้าจอ ไม่ได้พิสูจน์งานฝั่ง Rust
// ให้ภาพตรงกันทุกรอบ ตรึงเวลาเป็น 22 พ.ย. 2569 10:00 ปิดภาพเคลื่อนไหวกับเคอร์เซอร์กะพริบเฉพาะตอนถ่าย รอฟอนต์โหลดครบ
// ภาพจาก Linux ฟอนต์เรนเดอร์ต่างจาก Windows นิดหน่อย ใช้เทียบก่อนกับหลังในเครื่องเดียวกันเท่านั้น
// แบ่งเป็นส่วนในโฟลเดอร์ web-shots/ (BUGS ข้อ 936) part-1 · part-2
import {
  ONLY,
  OUT,
  SIZES,
  STILL,
  URL,
  chromium,
  join,
  rmSync,
  vite,
  waitSel,
  writeFileSync,
} from "./web-shots/part-1.mjs";
import { SHOTS } from "./web-shots/part-2.mjs";

// ---------------------------------------------------------------- ถ่าย
// วาดด้วยซีพียูเธรดเดียว ขอบมนกับตัวอักษรได้สีเดิมทุกรอบ (ไม่ตั้ง ภาพสองรอบติดกันต่างกันราว 50 จุดภาพที่สีห่างกัน 1 ระดับ)
const browser = await chromium.launch({
  args: [
    "--disable-gpu",
    "--disable-gpu-rasterization",
    "--disable-gpu-compositing",
    "--num-raster-threads=1",
    "--disable-partial-raster",
    "--force-color-profile=srgb",
    "--disable-lcd-text",
    "--font-render-hinting=none",
  ],
});
const fails = [];
let n = 0;
const jobs = SIZES.flatMap(([w, h]) =>
  SHOTS.map(([name, act]) => ({ w, h, name, act, file: `${w}x${h}-${name}.png` })),
).filter((j) => !ONLY || ONLY.has(j.name) || ONLY.has(j.file));
async function shoot({ w, h, act, file }) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date("2026-11-22T10:00:00+07:00"));
  const errs = [];
  p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  try {
    await p.goto(URL);
    await waitSel(p, "[data-navbar]");
    await p.addStyleTag({ content: STILL });
    // กราฟบนผืนภาพ (canvas) ไม่สั่งโหลดฟอนต์เอง โหลด Sarabun ทุกน้ำหนักก่อน ไม่งั้นบางรอบตัวหนังสือบนกราฟเป็นฟอนต์สำรอง
    await p.evaluate(() =>
      Promise.all(
        ["400", "500", "600", "700"].flatMap((wt) => [
          document.fonts.load(`${wt} 12px Sarabun`, "กขค abc 123"),
          document.fonts.load(`italic ${wt} 12px Sarabun`, "abc"),
        ]),
      ),
    );
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    await act(p);
    await p.waitForTimeout(700);
    await p.evaluate(() => document.fonts.ready);
    // รูปทุกรูปโหลดและถอดเสร็จก่อนถ่าย ไม่งั้นตอนเครื่องทำงานหนัก รูปย่อบางรูปยังเป็นภาพหยาบ (เจอที่รูปตัวอย่างในหน้าตั้งค่า เสียงและซับ)
    await p.evaluate(() =>
      Promise.all(
        [...document.images].map((i) =>
          i.complete
            ? i.decode().catch(() => {})
            : new Promise((r) => {
                i.onload = i.onerror = r;
              }),
        ),
      ),
    );
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    // ถ่ายซ้ำจนสองภาพติดกันตรงกัน (สูงสุด 6 รอบ) ตอนเครื่องทำงานหนัก เบราว์เซอร์วาดรูปย่อแบบหยาบก่อนแล้วค่อยวาดละเอียดทีหลัง
    let shot = await p.screenshot();
    for (let k = 0; k < 6; k++) {
      await p.waitForTimeout(250);
      const again = await p.screenshot();
      if (again.equals(shot)) break;
      shot = again;
    }
    writeFileSync(join(OUT, file), shot);
    n++;
    if (errs.length) fails.push(`${file} หน้าเว็บฟ้อง ${errs[0]}`);
  } catch (e) {
    fails.push(`${file} ${String(e.message ?? e).split("\n")[0]}`);
  }
  const miss = await p.evaluate(() => [...(window.__missing ?? [])]).catch(() => []);
  if (miss.length) writeFileSync(join(OUT, `${file}.missing.txt`), miss.join("\n"));
  else rmSync(join(OUT, `${file}.missing.txt`), { force: true });
  await ctx.close();
}
// ถ่ายพร้อมกันหลายหน้าต่าง (JOBS ค่าตั้งต้น 3) แต่ละหน้าต่างแยกกัน ภาพไม่ปนกัน
const JOBS = Number(process.env.JOBS ?? 3);
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(JOBS, jobs.length) }, async () => {
    while (next < jobs.length) await shoot(jobs[next++]);
  }),
);
await browser.close();
if (vite) vite.kill();
console.log(`ถ่ายแล้ว ${n} ภาพ ลง ${OUT}`);
if (fails.length) {
  console.log(`ถ่ายไม่ได้หรือหน้าเว็บฟ้อง ${fails.length} ภาพ`);
  for (const f of fails) console.log("  " + f);
  process.exit(1);
}
