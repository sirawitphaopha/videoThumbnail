// เลือกเรื่อง แผงขวา ขนาดปก สลับตาราง ค้นหา ไปหน้าอื่นแล้วกลับ · แยกจาก check-big-shelf.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
export async function switching(p, check) {
  // เลือกเรื่องกลางคลัง แผงขวาเปิดแล้วปิด
  const sel = await p.evaluate(async () => {
    const w = __wrap();
    w.scrollTop = w.scrollHeight / 2;
    await new Promise((r) => setTimeout(r, 500));
    const top = w.getBoundingClientRect().top,
      see = [...w.querySelectorAll(".book")].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.top > top + 200 && r.bottom < innerHeight - 200;
      }),
      e = see[3],
      id = e.dataset.mid,
      at = () => Math.round(w.querySelector(`[data-mid="${id}"]`)?.getBoundingClientRect().top ?? -9999);
    const press = (x) => {
      x.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      x.click();
    };
    const t0 = at(),
      b1 = await __during(async () => press(e), 1200),
      t1 = at(),
      open = !!document.querySelector(".detail, [data-detail]") || w.clientWidth,
      n1 = w.clientWidth,
      b2 = await __during(async () => press(w.querySelector(`[data-mid="${id}"]`)), 1200),
      t2 = at();
    return { ก่อน: t0, แผงเปิด: t1, แผงปิด: t2, แถวว่าง: [b1, b2], ชั้นแคบลง: n1 < w.clientWidth, open: !!open };
  });
  check(
    "เลือกเรื่องกลางคลัง แผงขวาเปิดปิด เรื่องนั้นอยู่ระดับเดิม ไม่มีแถวว่าง",
    Math.abs(sel.แผงเปิด - sel.ก่อน) <= 3 &&
      Math.abs(sel.แผงปิด - sel.ก่อน) <= 3 &&
      sel.แถวว่าง.every((x) => x === 0) &&
      sel.ชั้นแคบลง,
    sel,
  );

  const seg = (label, t) =>
    p.evaluate(
      ([label, t]) =>
        __during(async () => {
          [...document.querySelectorAll(`[aria-label="${label}"] button`)]
            .find((e) => e.offsetParent && e.textContent.includes(t))
            .click();
        }, 900),
      [label, t],
    );
  const sizes = [];
  for (const t of ["เล็ก", "ใหญ่", "กลาง"]) sizes.push(await seg("ขนาดปก", t));
  check(
    "เปลี่ยนขนาดปกตอนอยู่กลางคลัง ไม่เห็นแถวว่าง",
    sizes.every((x) => x === 0),
    sizes,
  );
  // เลือกไว้ สลับตาราง เรื่องนั้นอยู่กลางจอ
  const id = await p.evaluate(() => {
    const w = __wrap(),
      e = [...w.querySelectorAll(".book")].find((x) => {
        const r = x.getBoundingClientRect();
        return r.top > 250 && r.bottom < innerHeight - 100;
      });
    e.click();
    return e.dataset.mid;
  });
  await p.waitForTimeout(700);
  const mid = async () =>
    p.evaluate((id) => {
      const w = __wrap().getBoundingClientRect(),
        r = __wrap().querySelector(`[data-mid="${id}"]`)?.getBoundingClientRect();
      return r ? Math.round((r.top + r.bottom) / 2 - (w.top + w.bottom) / 2) : null;
    }, id);
  const s1 = await seg("มุมมอง", "ตาราง"),
    m1 = await mid(),
    n = await p.evaluate(() => ({
      แถว: __rows().length,
      วาด: __rows().filter((r) => !r.hasAttribute("data-far")).length,
      ว่าง: __blank(),
    }));
  check(
    "สลับเป็นตาราง เรื่องที่เลือกอยู่กลางจอ วาดไม่เกิน 120 แถวจาก 900",
    m1 !== null && Math.abs(m1) < 40 && n.แถว === 900 && n.วาด <= 120 && n.ว่าง === 0,
    { ห่างกลาง: m1, ...n, ว่างระหว่างสลับ: s1 },
  );
  const tj = await p.evaluate(async () => {
    const w = __wrap(),
      out = [];
    for (const f of [0, 0.5, 1, 0.2])
      out.push(
        await __during(async () => {
          w.scrollTop = (w.scrollHeight - w.clientHeight) * f;
        }, 250),
      );
    return out;
  });
  check(
    "ตาราง เลื่อนกระโดดสี่ที่ ไม่เห็นแถวว่าง",
    tj.every((x) => x === 0),
    tj,
  );
  const s2 = await seg("มุมมอง", "ภาพปก"),
    m2 = await mid();
  check("สลับกลับเป็นภาพปก เรื่องที่เลือกอยู่กลางจอ", m2 !== null && Math.abs(m2) < 60, { ห่างกลาง: m2, ว่าง: s2 });
  // ค้นหาจนเหลือน้อย แล้วล้าง
  await p.evaluate(() => {
    const w = __wrap();
    w.scrollTop = w.scrollHeight * 0.7;
  });
  await p.waitForTimeout(300);
  const box = p.locator('[aria-label="ค้นหาชื่อหนัง"]').first();
  await box.fill("089");
  await p.waitForTimeout(700);
  const q1 = await p.evaluate(() => [__rows().length, __wrap().querySelectorAll(".book").length, __blank()]);
  await box.fill("");
  await p.waitForTimeout(700);
  const q2 = await p.evaluate(() => [__rows().length, __blank()]);
  check(
    "ค้นหาจากกลางคลังเหลือไม่กี่เรื่อง เห็นครบ ล้างแล้วไม่มีแถวว่าง",
    q1[1] >= 10 && q1[1] <= 20 && q1[2] === 0 && q2[0] >= 80 && q2[1] === 0,
    [q1, q2],
  );
  // ไปหน้าอื่นแล้วกลับ
  const back = await p.evaluate(async () => {
    const nav = (t) =>
      [...document.querySelectorAll("[data-navlist] button.nav")]
        .find((y) => y.querySelector(".navtxt")?.textContent.trim() === t)
        .click();
    const w = __wrap();
    w.scrollTop = 5000;
    await new Promise((r) => setTimeout(r, 400));
    const y = w.scrollTop;
    nav("บิตเรต");
    await new Promise((r) => setTimeout(r, 400));
    const worst = await (async () => {
      let m = 0;
      nav("ชั้นวางหนัง");
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        m = Math.max(m, __blank());
      }
      return m;
    })();
    return [Math.round(y), Math.round(__wrap().scrollTop), worst];
  });
  check("ไปหน้าอื่นแล้วกลับ อยู่ที่เดิม ไม่มีแถวว่าง", back[2] === 0, back);
}
