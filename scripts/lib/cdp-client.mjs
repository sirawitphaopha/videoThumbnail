// ตัวกลางต่อพอร์ตดีบัก (debug port) ของหน้าต่างชั้นหนัง · ใช้ร่วมกันโดย scripts/cdp.mjs และตัวเทสหน้าจอทุกตัว
// พอร์ตดีบัก = ทางที่โปรแกรมเปิดไว้ในเครื่องตัวเอง ให้สคริปต์ต่อเข้าไปสั่งถ่ายภาพ กด พิมพ์ (สกิล testing-proof ข้อ 11.6)
// โปรแกรมต้องเปิดผ่าน scripts/dev-app.ps1 (ตั้ง WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222)
import { writeFileSync } from "node:fs";
import { guardSettings } from "./settings-guard.mjs";
/** เขียนภาพ ลองซ้ำเมื่อไฟล์ถูกโปรแกรมอื่นเปิดค้างชั่วครู่ (เจอ UNKNOWN -4094 กับภาพรายงานที่ git ติดตาม 11 พ.ย. 2569) */
const saveShot = (out, buf) => {
  for (let i = 0; ; i++) {
    try {
      writeFileSync(out, buf);
      return;
    } catch (e) {
      if (i >= 8 || !["UNKNOWN", "EBUSY", "EPERM"].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
    }
  }
};

export const PORT = process.env.CDP_PORT ?? "9222";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** guard จำโฟลเดอร์หนังกับมุมมองชั้นวางไว้ คืนให้เองเมื่อตัวตรวจจบ (settings-guard.mjs) · คำสั่งที่ตั้งใจเปลี่ยนค่าจริงส่ง guard: false */
export async function connect({ guard = true } = {}) {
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
  const waiting = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, bad } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) bad(new Error(msg.error.message));
      else ok(msg.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((ok, bad) => {
      const n = ++id;
      waiting.set(n, { ok, bad });
      ws.send(JSON.stringify({ id: n, method, params }));
    });

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };

  if (guard) await guardSettings(evaluate, PORT);

  const box = async (selector) => {
    const b = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      // ปุ่มที่อยู่ใต้แถบตรึงกดไม่โดน เลื่อนมากลางกล่องก่อน เหมือนคนใช้จริง
      const c0 = el.getBoundingClientRect(), hit = document.elementFromPoint(c0.left + c0.width / 2, c0.top + c0.height / 2);
      if (hit && !(el === hit || el.contains(hit) || hit.contains(el))) el.scrollIntoView({ block: "center", inline: "nearest" });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    })()`);
    if (!b) throw new Error(`ไม่เจอ ${selector}`);
    return b;
  };

  const move = (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  const hover = async (selector) => {
    const b = await box(selector);
    await move(b.x, b.y);
    return b;
  };
  const click = async (selector) => {
    const b = await hover(selector);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: 1 });
    return b;
  };

  /** ลากเมาส์จริงจาก (x0, y0) ไป (x1, y1) ทีละ steps ขั้น · button left right middle · modifiers Alt 1 Ctrl 2 Shift 8 (หน้าแก้ซับ ขั้น 5) */
  const drag = async (x0, y0, x1, y1, { button = "left", modifiers = 0, steps = 8 } = {}) => {
    const buttons = button === "left" ? 1 : button === "right" ? 2 : 4;
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x0, y: y0, modifiers });
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: x0,
      y: y0,
      button,
      buttons,
      clickCount: 1,
      modifiers,
    });
    for (let i = 1; i <= steps; i++) {
      await send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: x0 + ((x1 - x0) * i) / steps,
        y: y0 + ((y1 - y0) * i) / steps,
        button,
        buttons,
        modifiers,
      });
    }
    await send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: x1,
      y: y1,
      button,
      buttons: 0,
      clickCount: 1,
      modifiers,
    });
  };

  /** เลือกเรื่องบนชั้นวาง กดปกที่เลือกอยู่แล้วแผงจะปิด จึงกดเฉพาะตอนยังไม่ได้เลือก */
  const book = async (name) => {
    const sel = `.book[data-movie="${name}"]`;
    if (
      await evaluate(
        `!!document.querySelector(${JSON.stringify(sel + ".sel")}) && !!document.querySelector('[data-detail]')`,
      )
    )
      return;
    // หน้าเพิ่งโหลดใหม่ หรือค้างอยู่หน้าอื่น ยังไม่มีปกเลย พาไปชั้นวางแล้วรอจนมีปก ไม่เกิน 12 วินาที
    await evaluate(`(async () => {
      const shown = () => [...document.querySelectorAll(".book")].some((e) => e.getClientRects().length);
      const t = Date.now();
      while (!shown() && Date.now() - t < 12000) {
        const nav = [...document.querySelectorAll("[data-navbar] button")].find((b) => b.querySelector(".navtxt")?.textContent.trim() === "ชั้นวางหนัง");
        if (Date.now() - t > 1500) nav?.click();
        // ตัวตรวจก่อนหน้าทิ้งมุมมองตารางไว้ ไม่มีปกให้หา สลับเป็นภาพปก
        [...document.querySelectorAll("[data-pageslot=shelf] .seg button")].find((b) => b.getClientRects().length && b.textContent.trim() === "ภาพปก" && !b.classList.contains("on"))?.click();
        await new Promise((r) => setTimeout(r, 300));
      }
    })()`);
    // ชั้นวางวาดเฉพาะแถวใกล้จอ (lib/nearRows.ts) เรื่องที่อยู่ไกลยังไม่มีการ์ด เลื่อนลงทีละจอจนเจอ
    await evaluate(`(async () => {
      const seen = () => [...document.querySelectorAll(${JSON.stringify(sel)})].some((e) => e.getClientRects().length);
      const any = [...document.querySelectorAll(".book")].find((e) => e.getClientRects().length);
      let box = any?.parentElement;
      while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      // คลังเพิ่งโหลดหรือกำลังวาดใหม่ ยังไม่มีเรื่องนี้ รอก่อนไม่เกิน 5 วินาที แล้วค่อยเลื่อนหา (BUGS ข้อ 840.3)
      for (let t = Date.now(); !seen() && Date.now() - t < 5000 && document.querySelectorAll('.book').length < 3; ) await new Promise((r) => setTimeout(r, 150));
      if (!box || seen()) return;
      for (let y = 0; y <= box.scrollHeight && !seen(); y += Math.max(200, box.clientHeight * 0.8)) {
        box.scrollTop = y;
        await new Promise((r) => setTimeout(r, 80));
      }
    })()`);
    return click(sel);
  };
  /** หน้าโหลดตอนเปิดครั้งแรก รอจนช่องทางทดสอบ window.<ชื่อ> พร้อม ไม่เกิน 15 วินาที */
  const ready = async (name) => {
    for (const t = Date.now(); Date.now() - t < 15000; await sleep(120))
      if (await evaluate(`typeof window[${JSON.stringify(name)}] === "function"`).catch(() => false)) return true;
    return false;
  };
  /** หน้าตั้งค่าแบ่งเป็นหัวข้อ หัวข้ออื่นซ่อนอยู่ กดไม่ได้จนกว่าจะเลือกหัวข้อนั้น */
  const setNav = async (id) => {
    await click(`[data-setnav="${id}"]`);
    await sleep(150);
  };

  // Enter กับ Space ต้องส่งตัวอักษรไปด้วย ไม่งั้นเกิดแค่ keydown ปุ่มที่โฟกัสอยู่ไม่ถูกกด (ผลตรวจขั้น 0 โค้ดข้อ 8)
  const KEYS = {
    Enter: { code: "Enter", vk: 13, text: "\r" },
    Space: { key: " ", code: "Space", vk: 32, text: " " },
    Escape: { code: "Escape", vk: 27 },
    Tab: { code: "Tab", vk: 9 },
    Backspace: { code: "Backspace", vk: 8 },
    Delete: { code: "Delete", vk: 46 },
    Home: { code: "Home", vk: 36 },
    End: { code: "End", vk: 35 },
    ArrowDown: { code: "ArrowDown", vk: 40 },
    ArrowUp: { code: "ArrowUp", vk: 38 },
    ArrowLeft: { code: "ArrowLeft", vk: 37 },
    ArrowRight: { code: "ArrowRight", vk: 39 },
    F2: { code: "F2", vk: 113 },
  };
  const key = async (name) => {
    const k = KEYS[name] ?? { code: name, vk: 0 };
    const kk = k.key ?? name;
    await send("Input.dispatchKeyEvent", {
      type: k.text ? "keyDown" : "rawKeyDown",
      key: kk,
      code: k.code,
      windowsVirtualKeyCode: k.vk,
      ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}),
    });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: kk, code: k.code, windowsVirtualKeyCode: k.vk });
  };
  const type = (text) => send("Input.insertText", { text });

  /** ถ่ายภาพหน้าโปรแกรม คมเท่าจอจริง · ส่งตัวเลือก CSS = ครอปเฉพาะชิ้นนั้นพร้อมขอบ pad */
  const shot = async (out, selector, pad = 8) => {
    await evaluate("document.fonts.ready.then(() => true)");
    const params = { format: "png", captureBeyondViewport: false };
    if (selector) {
      const b = await box(selector);
      params.clip = {
        x: Math.max(0, b.left - pad),
        y: Math.max(0, b.top - pad),
        width: b.w + pad * 2,
        height: b.h + pad * 2,
        scale: 1,
      };
    }
    const r = await send("Page.captureScreenshot", params);
    saveShot(out, Buffer.from(r.data, "base64"));
    return out;
  };
  /** ถ่ายภาพตามพิกัด */
  const shotRect = async (out, x, y, width, height) => {
    await evaluate("document.fonts.ready.then(() => true)");
    const r = await send("Page.captureScreenshot", { format: "png", clip: { x, y, width, height, scale: 1 } });
    saveShot(out, Buffer.from(r.data, "base64"));
    return out;
  };

  // หน้าเพิ่งโหลดใหม่ เมนูซ้ายยังไม่ขึ้น ตัวตรวจกดเมนูไม่ติดแล้วตกทั้งไฟล์ รอให้หน้าจอพร้อมก่อน ไม่เกิน 15 วินาที
  for (const t = Date.now(); Date.now() - t < 15000; await sleep(120))
    if (await evaluate("document.querySelectorAll('[data-navbar] button').length > 0").catch(() => false)) break;
  return {
    send,
    evaluate,
    box,
    move,
    hover,
    click,
    drag,
    book,
    ready,
    setNav,
    key,
    type,
    shot,
    shotRect,
    close: () => ws.close(),
  };
}
