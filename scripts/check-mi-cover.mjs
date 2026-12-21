// หน้า MediaInfo ของเรื่องที่จับคู่ปกไว้ ภาพปกต้องตามมา (BUGS ข้อ 259 พี่กันบอก "เรื่อแงที่เราจับคู่ปก ตอนเราคลิกขวาเเล้วเลือก media infor เเต่ภาพปกมันไม่ตามมาด้วย")
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-mi-cover.mjs · ต้องมีเรื่องบนชั้นวางที่จับคู่ปกไว้และไม่มีปกในไฟล์ อ่านอย่างเดียว ไม่แก้ข้อมูล
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
try {
  await q(
    "[...document.querySelectorAll('[data-navbar] button')].find((x) => ['Shelf', 'ชั้นวางหนัง'].includes(x.querySelector('.navtxt')?.textContent.trim()))?.click(); return 1;",
  );
  await sleep(1200);
  const pick =
    await q(`const l = await window.__TAURI_INTERNALS__.invoke("get_library"); const m = (l.movies ?? l).find((x) => !x.thumb && (x.linked ?? []).length && !x.missing);
    return m ? { id: m.id, path: m.path, tall: (m.linked.find((k) => k.orient === "tall") ?? m.linked[0]).thumb } : null;`);
  check("ชั้นวางมีเรื่องที่จับคู่ปกไว้และไม่มีปกในไฟล์ ไว้ลอง", !!pick, pick?.path ?? "ไม่มี");
  if (pick) {
    // เรื่องที่จับคู่ปกไว้อาจอยู่คลังหนังผู้ใหญ่ ไม่อยู่ชั้นวางปกติ · แถวไกลจอยังไม่มีการ์ด เลื่อนหาทีละจอ
    for (const page of ["ชั้นวางหนัง", "คลังหนังผู้ใหญ่"]) {
      await q(
        `[...document.querySelectorAll('[data-navbar] button')].find((x) => x.querySelector('.navtxt')?.textContent.trim() === ${JSON.stringify(page)})?.click(); return 1;`,
      );
      await sleep(900);
      const found =
        await q(`const hit = () => [...document.querySelectorAll(".book")].find((x) => x.getClientRects().length && x.dataset.mid === ${JSON.stringify(pick.id)});
        let box = [...document.querySelectorAll(".book")].find((x) => x.getClientRects().length)?.parentElement; while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        for (let y = 0; box && !hit() && y <= box.scrollHeight; y += box.clientHeight * 0.8) { box.scrollTop = y; await new Promise((r) => setTimeout(r, 80)); }
        return !!hit();`);
      if (found) break;
    }
    const opened =
      await q(`const b = [...document.querySelectorAll(".book")].filter((x) => x.getClientRects().length).find((x) => x.dataset.mid === ${JSON.stringify(pick.id)});
      if (!b) return false; b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect();
      b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); return true;`);
    await sleep(500);
    await q(
      "[...document.querySelectorAll('[data-ctxmenu] button')].find((x) => /MediaInfo/.test(x.textContent))?.click(); return 1;",
    );
    await sleep(1500);
    const tail = pick.tall.split(/[\\/]/).pop();
    const got = await q(
      "const mc = document.querySelector('img.mc'), sc = document.querySelector('.mis-cover'); return { head: mc?.getAttribute('src') ?? null, side: sc?.getAttribute('src') ?? null, kind: sc?.dataset.miSidecover ?? null };",
    );
    check(
      "คลิกขวาเลือก MediaInfo ภาพปกหัวหน้ากับแผงสรุปเป็นปกที่จับคู่ไว้ (BUGS 259)",
      opened && !!got.head?.includes(tail) && !!got.side?.includes(tail) && got.kind === "shelf",
      JSON.stringify({ tail, ...got }),
    );
    await q(
      "[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'กลับไปชั้นวาง')?.click(); return 1;",
    );
  }
} finally {
  c.close();
}
const pass = results.filter(Boolean).length;
console.log(`\n${pass === results.length ? "✅" : "❌"} ผ่าน ${pass} จาก ${results.length}`);
process.exit(pass === results.length ? 0 : 1);
