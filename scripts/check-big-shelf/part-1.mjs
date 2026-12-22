// จำนวนที่วาด ความยาวแถบเลื่อน เลื่อนกระโดด หมุนล้อ เลื่อนสุด · แยกจาก check-big-shelf.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
export async function scrolling(p, check) {
  const a = await p.evaluate(() => ({
    แถว: __rows().length,
    การ์ด: __wrap().querySelectorAll(".book").length,
    ว่าง: __blank(),
  }));
  check(
    "คลัง 900 เรื่อง วาดไม่เกิน 200 ใบ แถวครบ ที่เห็นไม่มีแถวว่าง",
    a.การ์ด > 20 && a.การ์ด <= 200 && a.แถว >= 80 && a.ว่าง === 0,
    a,
  );
  // ความสูงรวมใกล้ของจริง วัดโดยเลื่อนไล่จนสุดแล้วเทียบ
  const h = await p.evaluate(async () => {
    const w = __wrap(),
      h0 = w.scrollHeight;
    for (let y = 0; y < w.scrollHeight; y += 700) {
      w.scrollTop = y;
      await new Promise((r) => setTimeout(r, 30));
    }
    return [h0, w.scrollHeight];
  });
  check("แถบเลื่อนยาวใกล้จริงตั้งแต่แรก ต่างไม่เกิน 3%", Math.abs(h[0] - h[1]) / h[1] < 0.03, h);
  const jump = await p.evaluate(async () => {
    const w = __wrap(),
      out = [];
    for (const f of [0.5, 0.02, 0.97, 0.3, 1, 0])
      out.push(
        await __during(async () => {
          w.scrollTop = (w.scrollHeight - w.clientHeight) * f;
        }, 250),
      );
    return out;
  });
  check(
    "ลากแถบเลื่อนกระโดดหกที่ ไม่เห็นแถวว่างสักเฟรม",
    jump.every((x) => x === 0),
    jump,
  );
  await p.evaluate(() => {
    __wrap().scrollTop = 0;
  });
  await p.mouse.move(700, 500);
  await p.waitForTimeout(300);
  const seeing = p.evaluate(() => {
    const y0 = __wrap().scrollTop;
    return __during(async () => {}, 2200).then((x) => [x, Math.round(__wrap().scrollTop - y0)]);
  });
  for (let i = 0; i < 60; i++) {
    await p.mouse.wheel(0, 240);
    await p.waitForTimeout(16);
  }
  const wheel = await seeing;
  check("หมุนล้อเมาส์เร็ว 60 ครั้งติดกัน ไม่เห็นแถวว่าง", wheel[0] === 0 && wheel[1] > 5000, wheel);
  const end = await p.evaluate(async () => {
    const w = __wrap();
    w.scrollTop = w.scrollHeight;
    await new Promise((r) => setTimeout(r, 400));
    w.scrollTop = w.scrollHeight;
    await new Promise((r) => setTimeout(r, 300));
    const e = [...w.querySelectorAll(".book")].at(-1),
      r = e.getBoundingClientRect();
    return [e.dataset.movie, r.bottom <= w.getBoundingClientRect().bottom + 2, w.querySelectorAll(".book").length];
  });
  check("เลื่อนสุด เห็นเรื่องสุดท้าย การ์ดไม่สะสม", end[0] === "เรื่องที่ 0899" && end[1] && end[2] <= 200, end);
}
