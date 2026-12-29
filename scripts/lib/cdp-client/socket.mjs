// หาหน้าต่าง Medikammer ในพอร์ตดีบัก ต่อสาย ส่งคำสั่งกับรับเหตุการณ์ · แยกจาก cdp-client.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
export const PORT = process.env.CDP_PORT ?? "9222";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openSocket() {
  // ลองทั้ง 127.0.0.1 กับ ::1 · โครมของพี่กันเปิดพอร์ตดีบัก 9222 ที่ 127.0.0.1 ด้วย (ตอบ 404) ส่วนหน้าต่างชั้นหนังฟังที่ ::1 (เจอ 5 ธ.ค. 2569 BUGS ข้อ 203.16)
  let list = [];
  for (const host of ["127.0.0.1", "[::1]"]) {
    try {
      const r = await fetch(`http://${host}:${PORT}/json`);
      if (r.ok) list = list.concat(await r.json());
    } catch {
      /* ที่อยู่นี้ไม่มีใครฟัง */
    }
  }
  if (!list.length) throw new Error(`ต่อพอร์ตดีบัก ${PORT} ไม่ได้ · เปิดโปรแกรมด้วย scripts/dev-app.ps1 ก่อน`);
  // เลือกเฉพาะหน้าของชั้นหนัง ห้ามหยิบหน้าแรกที่เจอ พอร์ต 9222 อาจเป็นของโปรแกรมอื่น (ผลตรวจขั้น 0 โค้ดข้อ 7)
  const ours = (t) =>
    t.type === "page" && (t.title === "Medikammer" || /^http:\/\/(localhost:1420|tauri\.localhost)\//.test(t.url));
  // หน้าแถบบนของหน้าต่างเว็บ (browser.html ชื่อ Medikammer เว็บ) ก็อยู่ที่ localhost:1420 · ห้ามหยิบแทนหน้าหลัก (เจอ 14 ธ.ค. 2569 BUGS ข้อ 574.1 ตัววัดไปวัดแถบบนสูง 78)
  const page = list.find((t) => ours(t) && !/\/browser\.html/.test(t.url));
  if (!page)
    throw new Error(
      `ไม่เจอหน้าต่าง Medikammer ในพอร์ต ${PORT} · เจอ: ${list.map((t) => `${t.title} (${t.url})`).join(" · ") || "ไม่มีหน้าไหนเลย"}`,
    );
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, bad) => {
    ws.onopen = ok;
    ws.onerror = bad;
  });
  let id = 0;
  const waiting = new Map(),
    ears = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, bad } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) bad(new Error(msg.error.message));
      else ok(msg.result);
    } else ears.get(msg.method)?.(msg.params);
  };
  // สายขาดเอง (โปรแกรมปิด หรือคำตอบใหญ่เกินราว 4 MB) เดิมตัวตรวจรอเงียบจนจบ ไม่รู้ว่าเพราะอะไร (BUGS ข้อ 1382.9)
  let leaving = false;
  ws.onclose = () => {
    if (leaving) return;
    const why = new Error("สายต่อกับโปรแกรมขาด โปรแกรมปิดไป หรือคำตอบใหญ่เกินที่สายรับไหว");
    for (const w of waiting.values()) w.bad(why);
    waiting.clear();
  };
  /** ฟังเหตุการณ์จากโปรแกรม เช่นภาพจอทีละเฟรม · คืนตัวเลิกฟัง */
  const on = (method, fn) => {
    ears.set(method, fn);
    return () => ears.delete(method);
  };
  const send = (method, params = {}) =>
    new Promise((ok, bad) => {
      const n = ++id;
      waiting.set(n, { ok, bad });
      ws.send(JSON.stringify({ id: n, method, params }));
    });

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    // คำสั่งของโปรแกรมที่ไม่สำเร็จคืนเป็นข้อความเปล่า ไม่มี description เดิมขึ้นแค่ Uncaught (in promise) ไม่รู้ว่าเพราะอะไร
    const x = r.exceptionDetails;
    if (x)
      throw new Error(x.exception?.description ?? (x.exception?.value && JSON.stringify(x.exception.value)) ?? x.text);
    return r.result.value;
  };

  const close = () => {
    leaving = true;
    ws.close();
  };
  return { send, on, evaluate, close };
}
