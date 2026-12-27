/* งานเตรียมของล่วงหน้า ทำตอนเครื่องว่างและไม่มีใครแตะเมาส์หรือแป้นอยู่ (BUGS ข้อ 1278.7)
   เดิมเตรียมทันทีที่เบราว์เซอร์บอกว่าว่าง ซึ่งว่างระหว่างเฟรมก็นับ กำลังเลื่อนหน้าอยู่จึงสะดุดครั้งละร้อยกว่า ms */
const HANDS = ["wheel", "pointerdown", "keydown"] as const;
/** ไม่ได้แตะนานเท่านี้ ถือว่าว่าง */
const OFF_MS = 600;

let touched = -Infinity,
  listening = false;
const touch = () => {
  touched = performance.now();
};
function listen() {
  if (listening) return;
  listening = true;
  HANDS.forEach((h) => window.addEventListener(h, touch, { capture: true, passive: true }));
}

/** รอ after ms แล้วทำตอนว่างครั้งเดียว · คืนตัวยกเลิก */
export function whenHandsOff(after: number, run: () => void): () => void {
  listen();
  let timer = 0,
    idle = 0;
  const go = () => {
    idle = requestIdleCallback(
      () => {
        const wait = OFF_MS - (performance.now() - touched);
        if (wait > 0) timer = window.setTimeout(go, wait);
        else run();
      },
      { timeout: 500 },
    );
  };
  timer = window.setTimeout(go, after);
  return () => {
    window.clearTimeout(timer);
    if (idle) cancelIdleCallback(idle);
  };
}
