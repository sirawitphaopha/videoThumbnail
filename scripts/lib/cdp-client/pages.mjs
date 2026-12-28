// พาไปหน้าที่ต้องการ เลือกเรื่องบนชั้นวาง รอช่องทางทดสอบ เลือกหัวข้อหน้าตั้งค่า · แยกจาก cdp-client.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
import { sleep } from "./socket.mjs";

/** ช่องทางทดสอบอยู่ที่เมนูไหน */
const MENU = { __subClear: "ซับไตเติล", __subOpen: "ซับไตเติล" };

export function pages({ evaluate, click }) {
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
  /** หน้าโหลดตอนเปิดครั้งแรก รอจนช่องทางทดสอบ window.<ชื่อ> พร้อม ไม่เกิน 15 วินาที
   * หน้าเพิ่งโหลดใหม่ช้ากว่าที่ตัวตรวจรอ กดเมนูครั้งแรกไม่ติด ช่องทางไม่มีวันมา จึงกดเมนูซ้ำทุกวินาทีครึ่ง (BUGS ข้อ 1296) */
  const ready = async (name) => {
    const menu = MENU[name];
    let next = Date.now() + 1500;
    for (const t = Date.now(); Date.now() - t < 15000; await sleep(120)) {
      if (await evaluate(`typeof window[${JSON.stringify(name)}] === "function"`).catch(() => false)) return true;
      if (!menu || Date.now() < next) continue;
      next = Date.now() + 1500;
      await evaluate(
        `[...document.querySelectorAll("[data-navbar] button")].find((b) => b.querySelector(".navtxt")?.textContent.trim() === ${JSON.stringify(menu)})?.click()`,
      ).catch(() => {});
    }
    return false;
  };
  /** หน้าตั้งค่าแบ่งเป็นหัวข้อ หัวข้ออื่นซ่อนอยู่ กดไม่ได้จนกว่าจะเลือกหัวข้อนั้น */
  const setNav = async (id) => {
    await click(`[data-setnav="${id}"]`);
    await sleep(150);
  };

  return { book, ready, setNav };
}
