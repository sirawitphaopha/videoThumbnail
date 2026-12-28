// หาตำแหน่งของบนจอ ชี้ กด ลาก · แยกจาก cdp-client.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
export function mouse({ send, evaluate }) {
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

  /** กดของที่เพิ่งเลื่อนเข้าจอ รอจนหยุดนิ่งก่อน ไม่งั้นโดนปุ่มข้าง ๆ · แผงรายละเอียดหนังเลื่อนราว 0.15 วินาที (BUGS ข้อ 1296.3) */
  const clickStill = async (selector) => {
    for (let i = 0, was = null; i < 30; i++) {
      const b = await box(selector);
      if (was && was.x === b.x && was.y === b.y) break;
      was = b;
      await new Promise((r) => setTimeout(r, 60));
    }
    return click(selector);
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

  return { box, move, hover, click, clickStill, drag };
}
