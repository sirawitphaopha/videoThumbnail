/* รูปในการ์ดขึ้นเรียงจากบนลงล่าง ใบไหนรูปยังไม่ครบขึ้นโครงจางไว้ก่อน (BUGS ข้อ 861 · สไตล์ jav-covers-load.css)
   การ์ดได้ data-ready เมื่อรูปของตัวเองครบ และใบก่อนหน้าขึ้นหมดแล้ว · การ์ดที่ยังรอข้อมูลอื่นใส่ data-wait ไว้ */
import { useLayoutEffect, type RefObject } from "react";

/** รอใบที่ช้าไม่เกินนี้ แล้วปล่อยใบถัดไปขึ้นก่อน รูปเดียวเสียไม่ทำให้ทั้งหน้าค้าง */
const PATIENCE = 2500;
/** ระยะห่างระหว่างใบที่ขึ้นต่อกัน (มิลลิวินาที) */
const STEP = 45;

/** จำนวนใบจากบนที่ขึ้นได้ · late คือรอจนเกินเวลาแล้ว ใบที่ครบขึ้นได้เลยไม่ต้องรอใบก่อนหน้า */
export function readyOnes(full: boolean[], late: boolean): boolean[] {
  let open = true;
  return full.map((f) => {
    if (!late) open = open && f;
    return late ? f : open;
  });
}

const isFull = (card: HTMLElement) =>
  card.dataset.wait === undefined && [...card.querySelectorAll("img")].every((im) => im.complete);

export function useOrderedCards(root: RefObject<HTMLElement | null>, on: boolean) {
  useLayoutEffect(() => {
    const box = root.current;
    if (!on || !box) return;
    let late = false,
      pause = 0;
    /** ใบที่อยู่ในจอขึ้นทีละใบ ตาเห็นไล่จากบนลงล่าง · ใบนอกจอขึ้นเลย เลื่อนไปถึงแล้วไม่ต้องรอ */
    const step = (atOnce = false) => {
      if (pause) return;
      const left = [...box.children].filter(
        (c): c is HTMLElement => c instanceof HTMLElement && c.dataset.ready === undefined,
      );
      const show = readyOnes(left.map(isFull), late);
      for (const [i, card] of left.entries()) {
        if (!show[i]) continue;
        card.dataset.ready = "";
        const at = card.getBoundingClientRect();
        if (atOnce || at.bottom < 0 || at.top > window.innerHeight) continue;
        pause = window.setTimeout(() => {
          pause = 0;
          step();
        }, STEP);
        return;
      }
    };
    const onPic = () => step();
    // เปิดหน้าแล้วรูปมีครบอยู่ก่อน ขึ้นพร้อมกันทันที ไม่หน่วง
    step(true);
    const timer = setTimeout(() => {
      late = true;
      step();
    }, PATIENCE);
    box.addEventListener("load", onPic, true);
    box.addEventListener("error", onPic, true);
    const seen = new MutationObserver(onPic);
    seen.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-wait"] });
    return () => {
      clearTimeout(timer);
      clearTimeout(pause);
      box.removeEventListener("load", onPic, true);
      box.removeEventListener("error", onPic, true);
      seen.disconnect();
    };
  }, [root, on]);
}
