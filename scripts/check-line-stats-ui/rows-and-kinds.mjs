// กล่องตัวเลข ตารางทุกรุ่น ปุ่มลัด และชนิดบรรทัดของหน้าบรรทัดโค้ด · แบ่งจาก step-2.mjs ที่ยาวเกินเกณฑ์ (BUGS ข้อ 1179)

export async function rowsAndKinds(ctx) {
  const { ROOT, check, join, n, openPop, p, readFileSync, tag } = ctx;
  // 218 กล่องตัวเลขบอกรหัส commit 7 ตัวทุกจุด
  const tipC = await p.evaluate(async () => {
    const el = document.querySelector("[data-lines-hit]"),
      h = el.getBoundingClientRect();
    el.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, clientX: h.left + h.width * 0.5, clientY: h.top + 40 }),
    );
    await new Promise((r) => setTimeout(r, 120));
    const t = document.querySelector("[data-lines-tip] .lst-tip-c")?.textContent ?? "";
    el.dispatchEvent(new PointerEvent("pointerleave"));
    return t;
  });
  check(`${tag} 218 กล่องตัวเลขบอก commit ตามด้วยรหัส 7 ตัว`, /^commit [0-9a-f]{7}$/.test(tipC), tipC);
  // 215 คอลัมน์หน้าจอกับ Rust มีตัวเลขเพิ่มจากแถวก่อน · 217 ชื่อกลุ่มคำทับศัพท์เป็นภาษาอังกฤษ
  const gc = await p.evaluate(() => ({
    heads: [...document.querySelectorAll("[data-lines-gcol]")].map((h) => h.textContent),
    d: document.querySelector("[data-lines-row='0.11.4'] .lst-gd")?.textContent ?? "",
    names: JSON.parse(
      JSON.stringify([...document.querySelectorAll("[data-lines-table] thead th")].map((t) => t.textContent)),
    ),
  }));
  check(
    `${tag} 215 ตารางมีคอลัมน์หน้าจอกับ Rust ตัวเลขเพิ่มจากแถวก่อนมีเครื่องหมาย`,
    gc.heads.join() === "หน้าจอ,Rust" && /^[+−]?[\d,]+$/.test(gc.d),
    JSON.stringify(gc),
  );
  const ptsN = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"))
    .points.length;
  check(
    `${tag} 217 ชนิดบรรทัดเป็น Code Comment บรรทัดว่าง ในหัวตาราง`,
    gc.names.includes("Code") && gc.names.includes("Comment") && gc.names.includes("บรรทัดว่าง") && ptsN > 0,
    gc.names.join(),
  );
  // 209 209.1 209.2 กางรุ่นดู commit ย่อย แถวย่อยมีรหัส 7 ตัวกับปุ่ม ⓘ ตรงแนวเดียว วันเวลาไม่ตกบรรทัด
  const sub = await p.evaluate(async () => {
    const b = [...document.querySelectorAll("[data-lines-open]")].find((x) => x.dataset.linesOpen !== "now");
    if (!b) return null;
    b.click();
    await new Promise((r) => setTimeout(r, 150));
    const rows = [...document.querySelectorAll("[data-lines-sub]")];
    const xs = rows.map((t) => Math.round(t.querySelector(".lst-hash button").getBoundingClientRect().left));
    const out = {
      n: rows.length,
      ids: rows.every((t) => /^[0-9a-f]{7}$/.test(t.querySelector(".lst-hid").textContent)),
      x: new Set(xs).size,
      oneLine: rows.every((t) => t.cells[1].getBoundingClientRect().height < 40),
      label: b.getAttribute("aria-label"),
    };
    b.click();
    await new Promise((r) => setTimeout(r, 100));
    out.closed = !document.querySelector("[data-lines-sub]");
    return out;
  });
  check(
    `${tag} 209 กางรุ่นได้ commit ย่อยมากกว่าหนึ่งตัว แถวย่อยมีรหัส 7 ตัว ปุ่ม ⓘ ตรงแนวเดียว วันเวลาบรรทัดเดียว กดอีกครั้งหุบ`,
    !!sub && sub.n > 1 && sub.ids && sub.x === 1 && sub.oneLine && sub.closed,
    JSON.stringify(sub),
  );

  // ปุ่มลัด ใช้งานจริง เหลือสี่กลุ่ม ยอดรวมเท่าผลรวมของสี่ปุ่ม กราฟเหลือสี่ชั้น
  await openPop();
  await p.locator("[data-lines-filterpanel] .seg[aria-label='เลือกกลุ่มที่นับ'] button", { hasText: "ใช้งานจริง" }).click();
  await p.waitForTimeout(150);
  check(
    `${tag} 205.4.2 นับบางส่วนมีจุดสีที่ปุ่ม ชื่อปุ่มไม่ยาวขึ้น`,
    await p.evaluate(() => {
      const b = document.querySelector("[data-lines-filterbtn]");
      return b.classList.contains("partial") && b.innerText.trim() === "ส่วนที่นับ";
    }),
    "",
  );
  const live = await p.evaluate(() => ({
    on: [...document.querySelectorAll(".lst-chip.on[data-lines-group]")].map((c) => [
      c.dataset.linesGroup,
      c.querySelector("em").textContent,
    ]),
    total: document.querySelector("[data-lines-total] .lst-count").dataset.v,
    areas: document.querySelectorAll("[data-lines-area]").length,
  }));
  const liveSum = live.on.reduce((s, [, v]) => s + n(v), 0);
  check(
    `${tag} ปุ่มใช้งานจริงเลือกหน้าจอ สไตล์ Rust ข้อความ ยอดรวมเท่าผลรวมสี่กลุ่ม กราฟสี่ชั้น`,
    live.on.map((x) => x[0]).join() === "ui,style,rust,data" && liveSum === n(live.total) && live.areas === 4,
    JSON.stringify(live),
  );

  // ติ๊กชนิดบรรทัด เอาบรรทัดว่างออก ยอดรวมลดเท่าบรรทัดว่างของสี่กลุ่ม ตารางเหลือสองคอลัมน์ชนิด
  await p.click("[data-lines-kind='2']");
  await p.waitForTimeout(150);
  const k = await p.evaluate(() => ({
    total: document.querySelector("[data-lines-total] .lst-count").dataset.v,
    heads: [...document.querySelectorAll("[data-lines-table] th")].map((t) => t.textContent),
  }));
  check(
    `${tag} เอาบรรทัดว่างออก ยอดรวมลดลง ตารางไม่มีคอลัมน์บรรทัดว่าง`,
    n(k.total) < liveSum && !k.heads.includes("บรรทัดว่าง") && k.heads.includes("Code"),
    JSON.stringify(k),
  );
  await p.click("[data-lines-kind='0']");
  await p.click("[data-lines-kind='1']");
  await p.waitForTimeout(150);
  const last = await p.evaluate(() =>
    [...document.querySelectorAll(".lst-chip.on[data-lines-kind]")].map((c) => c.dataset.linesKind).join(),
  );
  check(`${tag} ชนิดบรรทัดเหลืออย่างน้อยหนึ่งชนิด กดตัวสุดท้ายไม่ปิด`, last === "1", last);
  await p.click("[data-lines-kind='0']");
  await p.click("[data-lines-kind='2']");
  await p.waitForTimeout(100);

  // กราฟซ้อนตามชนิดบรรทัด สามชั้น · ชี้ที่ปลายขวาสุด กล่องตัวเลขขึ้น รวมเท่ายอดตอนนี้ และอยู่ในกรอบกราฟ
  if (await p.$("[data-lines-filterpanel]")) {
    await p.keyboard.press("Escape");
    await p.waitForTimeout(150);
  }
  await p.locator(".seg button", { hasText: "ชนิดบรรทัด" }).click();
  await p.waitForTimeout(150);
  const areasK = await p.evaluate(() =>
    [...document.querySelectorAll("[data-lines-area]")].map((a) => a.dataset.linesArea).join(),
  );
  const r = await p.locator("[data-lines-hit]").boundingBox();
  await p.mouse.move(r.x + r.width - 1, r.y + r.height / 2);
  await p.waitForTimeout(200);
  const tip = await p.evaluate(() => {
    const t = document.querySelector("[data-lines-tip]");
    if (!t) return null;
    const a = t.getBoundingClientRect(),
      c = document.querySelector("[data-lines-chart]").getBoundingClientRect();
    return {
      sum: t.querySelector(".lst-tip-t b").textContent,
      head: t.querySelector(".lst-tip-h").textContent,
      inside: a.left >= c.left - 1 && a.right <= c.right + 1 && a.bottom <= c.bottom + 4,
      total: document.querySelector("[data-lines-total] .lst-count").dataset.v,
    };
  });
  check(
    `${tag} กราฟซ้อนตามชนิดบรรทัดสามชั้น ชี้ปลายขวาขึ้นตอนนี้ ตัวเลขรวมเท่ายอดสรุป กล่องอยู่ในกรอบกราฟ`,
    areasK === "k0,k1,k2" && tip && tip.head.startsWith("ตอนนี้") && n(tip.sum) === n(tip.total) && tip.inside,
    JSON.stringify({ areasK, tip }),
  );
  // ซูมกับยืดแล้วลากได้ทุกทิศ (BUGS ข้อ 1308)
  const base = () => p.locator("[data-lines-chart]:visible .lst-axis").first().textContent();
  for (let i = 0; i < 2; i++) await p.click("[data-lines-zoomin]:visible");
  await p.locator("[data-lines-vzoom]:visible").hover();
  for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -100);
  await p.waitForTimeout(200);
  const at = { x: r.x + r.width / 2, y: r.y + r.height * 0.3 },
    low0 = await base();
  await p.mouse.move(at.x, at.y);
  await p.mouse.down();
  await p.mouse.move(at.x + 60, at.y + r.height * 0.6, { steps: 8 });
  await p.mouse.up();
  const low1 = await base();
  await p.click("[data-lines-zoomreset]:visible");
  await p.waitForTimeout(150);
  check(`${tag} ยืดกราฟแล้วลากลงเห็นส่วนที่สูงขึ้น ล้างการซูมกลับมาเห็นฐาน`, low0 === "0" && n(low1) > 0 && (await base()) === "0", [
    low0,
    low1,
  ]);
  // ชี้ commit ที่ข้อความมีจุดกลาง (หาจากไฟล์ข้อมูล) กล่องต้องไม่มีจุดกลาง จุดกลางกลายเป็นจุลภาค
  const pts = JSON.parse(
    readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"),
  ).points;
  const di = pts.findIndex((q) => q.s.includes("·")),
    N = pts.length + 1;
  await p.mouse.move(r.x + (di / (N - 1)) * r.width, r.y + 10);
  await p.waitForTimeout(150);
  const dotTip = await p.evaluate(() => document.querySelector("[data-lines-tip] .lst-tip-s")?.textContent ?? null);
  check(
    `${tag} ชื่องานในกล่องตัวเลขไม่มีจุดกลาง (commit ${pts[di]?.h} ที่ข้อความมีจุดกลาง)`,
    di >= 0 && !!dotTip && !dotTip.includes("·") && dotTip.includes(","),
    dotTip ?? "ไม่มีกล่อง",
  );
  Object.assign(ctx, { r });
}
