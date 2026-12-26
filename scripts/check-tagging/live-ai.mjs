// ส่วนของ AI ในการลองหน้าติดแท็กในโปรแกรมจริง (BUGS ข้อ 1231) · โมเดล JoyTag ตัวจริงดูหนังห้องสีที่สร้างเอง พัก ทำต่อ แล้วเอาออก
// ไม่รอจนดูครบเรื่อง ความแม่นวัดแยกกับหนังที่มีเฉลย (src-tauri/src/filmtag/hint/real_tests.rs)
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** ของที่ AI ทำค้างไว้ */
const WORK = join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer", "film-ai", "work");
/** c t invoke until check ของ openLive */
export async function tryAi({ c, t, invoke, until, check }, { file, shot }) {
  const { jobs: before } = await invoke("filmhint_queue");
  if (before.length) return check("คิว AI ของพี่กันว่าง จึงลองได้", false, before.length);
  const kept = () => (existsSync(WORK) ? readdirSync(WORK).length : 0),
    was = kept(),
    job = async () => (await invoke("filmhint_queue")).jobs.find((j) => j.path === file);
  try {
    await c.click("[data-tg-ai]");
    check("แผง AI เปิดได้", await until(() => t.has("[data-tg-aipanel] [data-tg-aiset]"), 8000));
    await c.evaluate(
      `[...document.querySelectorAll("[data-tg-aiset] .seg button")].find((b) => b.innerText.includes("เร็ว")).click()`,
    );
    check("บอกเวลาที่คาดก่อนกด", await until(() => t.has("[data-tg-guess]"), 8000));
    await shot("แผง-AI");
    await c.click('[data-tg-aido="start"]');
    const moving = await until(async () => (await job())?.share > 0.004, 90_000, 300),
      first = await job();
    check("JoyTag เริ่มดูหนังแล้ว", moving && first.state === "work", first);
    await shot("AI-กำลังดู");
    await invoke("filmhint_run", { on: false });
    check("พักแล้วเรื่องกลับไปรอ", await until(async () => (await job())?.state === "wait", 15_000), await job());
    const paused = await job();
    check("จำที่ทำแล้วไว้บนดิสก์", kept() === was + 1 && paused.share > 0, [kept(), paused.share]);
    await invoke("filmhint_run", { on: true });
    check("เริ่มใหม่ทำต่อจากเดิม", await until(async () => (await job())?.share > paused.share + 0.002, 90_000, 300), [
      paused.share,
      (await job())?.share,
    ]);
    await invoke("filmhint_drop", { ids: [paused.id] });
    check("เอาออกกลางทางแล้วไม่มีไฟล์ค้าง", await until(() => kept() === was, 15_000), kept());
    check("คิวหยุดเดินเอง", await until(async () => !(await invoke("filmhint_queue")).running, 15_000));
  } finally {
    const left = await job();
    if (left) await invoke("filmhint_drop", { ids: [left.id] });
    if (await t.has("[data-tg-aipanel]")) await c.click("[data-tg-ai]");
  }
}
