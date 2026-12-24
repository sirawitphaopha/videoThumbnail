// หน้าต่างหาเรื่องที่คุ้มบนจอของโปรแกรมจริง เปิด นับเวลา ดูแถวแรก ติ๊กแล้วเอาออก ปิด (แผน encode ชั้น 4.3) · 🔴 ไม่กดใส่คิว คิวเป็นของพี่กัน
import { WORTH } from "./names.mjs";
import { installAim } from "../check-encode-score/in-page.mjs";
import { installSee } from "../check-encode/measure-base.mjs";
import { installLab } from "../check-lab/in-page.mjs";
import { installWorth } from "./in-page.mjs";
import { rowWrong } from "./right.mjs";

export async function screen({ c, t, check, SHOTS }) {
  console.log("\n── บนจอ");
  await c.evaluate(`(${installSee})(); (${installLab})({}); (${installAim})(); (${installWorth})();`);
  await t.page("encode");
  if (!check("หน้า encode มีปุ่มหาเรื่องที่คุ้ม", await t.until(() => t.has(WORTH.open), 5000))) return;
  const ms = await c.evaluate(`(async () => {
    const start = performance.now();
    document.querySelector('${WORTH.open}').click();
    while (!window.__worth.seen().length && !document.querySelector('${WORTH.none}') && performance.now() - start < 8000) await window.__worth.frame();
    return performance.now() - start;
  })()`);
  check(`รายการขึ้นภายในหนึ่งวินาทีหลังกด ใช้ ${ms.toFixed(0)} มิลลิวินาที`, ms <= 1000, ms);
  const { rows } = await t.invoke("venc_worth", { adult: false }),
    seen = await c.evaluate("window.__worth.seen()"),
    // บอกแค่เลขแถว ชื่อเรื่องเป็นของส่วนตัว
    wrong = seen.flatMap((r, i) => (rowWrong(r, rows[i] ?? { gain: {}, title: "" }).length ? [i + 1] : []));
  check("แถวที่เห็นตรงกับที่ Rust ส่ง", rows.length === 0 || (seen.length > 0 && !wrong.length), { แถวที่ผิด: wrong });
  if (rows.length > 60) {
    const [drawn, fits] = await c.evaluate("[window.__worth.drawn().length, window.__worth.fits()]");
    check(`วาดเฉพาะแถวใกล้จอ ${drawn} จาก ${rows.length} แถว`, drawn <= fits * 3 + 12, [drawn, fits]);
  }
  const free = seen.find((r) => r.able);
  if (free) {
    const on = () => c.evaluate(`window.__worth.read(document.querySelector('${WORTH.row(free.movie)}')).ticked`),
      press = () => c.click(WORTH.in(free.movie, "tick"));
    await press();
    check("ติ๊กแล้วขึ้น", await t.until(on, 3000));
    await press();
    check("กดอีกครั้งเอาออก", await t.until(async () => !(await on()), 3000));
  }
  await c.shot(`${SHOTS}/เรื่องที่คุ้ม คลังทั่วไป.png`);
  await c.key("Escape");
  check("ปิดหน้าต่างแล้ว", await t.until(async () => !(await t.has("[data-worth]")), 3000));
}
