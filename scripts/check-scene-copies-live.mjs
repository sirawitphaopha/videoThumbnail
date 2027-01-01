// ฉากที่หนังถูกย้ายและมีสำเนาสองไฟล์ในโปรแกรมจริง โปรแกรมไม่เดา ให้เลือกไฟล์เองแล้วฉากต่อกับไฟล์นั้น (BUGS ข้อ 1526 · รายงานตรวจรอบ 3 ข้อ 23)
// ใช้: node scripts/check-scene-copies-live.mjs [โฟลเดอร์เก็บภาพ] จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs)
import { copyFileSync, mkdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { openLive } from "./check-scene/live.mjs";

const SHOTS = process.argv[2] ?? "test-media/ผลเทส/ฉากสองสำเนา",
  L = await openLive("copies", SHOTS),
  { c, t, invoke, until, check } = L;
const mine = async (id) => (await L.all()).find((s) => s.id === id);
try {
  const title = "ไฟล์เทสฉากสองสำเนา",
    was = L.film("main", "เดิม", title);
  await L.shelve([dirname(was)]);
  const movie = (await L.movieAt(was)).id,
    { id } = await invoke("scene_add", { path: was, movie, from: 1, to: 2, frames: [24, 47] });
  const copies = ["ที่หนึ่ง", "ที่สอง"].map((dir) => {
    const to = join(L.TEMP, dir, `${title}.mkv`);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(was, to);
    return to;
  });
  // โปรแกรมกำลังอ่านไฟล์นี้ถ่ายหน้าปกของฉากอยู่ได้ รอจนปล่อย
  const gone = () => {
    try {
      unlinkSync(was);
      return true;
    } catch {
      return false;
    }
  };
  if (!(await until(gone, 20_000, 250))) throw new Error("ลบไฟล์เดิมของหนังทดสอบไม่ได้");
  await L.shelve(copies.map(dirname));
  check("โปรแกรมไม่เดาว่าเป็นไฟล์ไหน", (await mine(id)).unsure?.length === 2, await mine(id));
  check("เข้าหน้าฉากจากเมนู", await t.page("scene"));
  const row = `[data-sp-row="${id}"]`;
  check("ฉากขึ้นในรายการ", await until(() => t.has(row), 8000, 100));
  await c.click(`${row} button`);
  const box = `[data-sp-which="${id}"]`;
  const asked = await until(() => t.has(box), 8000, 100);
  check("บอกว่าเจอสองไฟล์ ให้เลือกเอง", asked && (await t.text(box)).includes("2 ไฟล์"), asked && (await t.text(box)));
  if (asked) {
    const wide = await c.evaluate(
      `(() => { const b = document.querySelector('${box}'); return Math.max(b.scrollWidth - b.clientWidth, b.getBoundingClientRect().right - innerWidth); })()`,
    );
    check("ที่อยู่ยาวไม่ล้นกล่อง", wide <= 0, wide);
    const cut = await c.evaluate(
      `[...document.querySelectorAll('${box} button')].some((b) => b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight || getComputedStyle(b.firstElementChild).textOverflow === "ellipsis")`,
    );
    check("ที่อยู่ไฟล์เห็นครบทั้งสองบรรทัด ไม่ถูกตัด", !cut);
    await c.shot(join(SHOTS, "เลือกไฟล์ของฉาก.png"), box, 12);
    const second = await c.evaluate(`document.querySelectorAll('${box} button')[1].title`);
    await c.click(`${box} button:nth-of-type(2)`);
    await until(async () => (await mine(id)).here, 8000, 100);
    const joined = await mine(id);
    check("เลือกแล้วฉากต่อกับไฟล์นั้น", joined.file.path === second && copies.includes(second), joined);
    check("กล่องเลือกหายไป", await until(async () => !(await t.has(box)), 4000, 100));
  }
} catch (e) {
  check("ไปจนจบ", false, String(e));
}
await L.finish();
