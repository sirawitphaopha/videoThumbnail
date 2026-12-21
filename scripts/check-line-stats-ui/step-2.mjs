// step-2 · ส่วนหนึ่งของ check-line-stats-ui.mjs เนื้อในวงวนบรรทัด 338 ถึง 636 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกทุกช่วงตามลำดับในวงวนเดิม ชื่อที่ใช้ร่วมกันส่งผ่านกล่อง ctx · ผลเหมือนตอนอยู่ไฟล์เดียว

export async function step2(ctx) {
  const { ROOT, check, join, n, openPop, p, readFileSync, tag } = ctx;
  const look = await p.evaluate(() => {
    const tw = [...document.querySelectorAll(".lst-tile")]
      .filter((t) => t.getClientRects().length)
      .map((t) => Math.round(t.getBoundingClientRect().width));
    const h3 = (k) => Math.round(document.querySelector(`[data-setcard=${k}] h3`).getBoundingClientRect().height);
    const lines = h3("lines");
    document.querySelector("[data-setnav=folders]")?.click();
    const tile = document.querySelector(".lst-tile"),
      win = getComputedStyle(document.documentElement).getPropertyValue("--win").trim();
    const fr = document.querySelector(".lst-frow");
    return {
      tw,
      lines,
      tb: Math.round(document.querySelector(".titlebar")?.getBoundingClientRect().height ?? 0),
      color: getComputedStyle(document.querySelector("[data-lines-total] b")).color,
      tileBg: getComputedStyle(tile).backgroundColor,
      win,
      copyInRow: !!fr.querySelector("[data-lines-copy]"),
      copyRight:
        Math.abs(
          fr.querySelector("[data-lines-copy]").getBoundingClientRect().right - fr.getBoundingClientRect().right,
        ) <= 1,
      rowH: Math.round(fr.getBoundingClientRect().height),
      sideW: Math.round(document.querySelector(".lst-side").getBoundingClientRect().width),
      sameTop:
        Math.abs(
          fr.querySelector("[data-lines-copy]").getBoundingClientRect().top -
            fr.querySelector(".lst-fpop").getBoundingClientRect().top,
        ) <= 1,
      noHead: ![...document.querySelectorAll("[data-setcard=lines] .imghead")].some(
        (h) => h.textContent.trim() === "ทุกรุ่น",
      ),
      stackIcons: [...fr.querySelectorAll(".seg button")].every((b) => !!b.querySelector("svg")),
    };
  });
  await p.waitForTimeout(150);
  const foldersH = await p.evaluate(() =>
    Math.round(document.querySelector("[data-setcard=folders] h3").getBoundingClientRect().height),
  );
  await p.click("[data-setnav=lines]");
  await p.waitForTimeout(200);
  const hex = (c) =>
    "#" +
    (c.match(/\d+/g) ?? [])
      .slice(0, 3)
      .map((x) => (+x).toString(16).padStart(2, "0"))
      .join("");
  check(
    `${tag} 204.5 การ์ดสามใบกว้าง 156 จุดเท่ากัน ล็อกไม่ขยาย`,
    look.tw.length === 3 && look.tw.every((w) => w === 156),
    look.tw.join(),
  );
  check(
    `${tag} 204.2.2 แถบหัวข้อสูงเท่าแถบชื่อโปรแกรม 34 จุด และเท่าแท็บแรก`,
    look.lines === look.tb && look.lines === 34 && look.lines === foldersH,
    `${look.lines} แถบชื่อ ${look.tb} แท็บแรก ${foldersH}`,
  );
  const rgb = (look.color.match(/[\d.]+/g) ?? []).map(Number);
  const gray = look.color.startsWith("oklch")
    ? Math.abs(rgb[1] ?? 1) < 0.001
    : Math.max(...rgb.slice(0, 3)) - Math.min(...rgb.slice(0, 3)) <= 2;
  check(
    `${tag} 204.3.1 พื้นการ์ดขาว เลขรวมเทาเข้ม (ไม่มีสี)`,
    hex(look.tileBg) === look.win.toLowerCase() && gray,
    `${look.tileBg} ${look.color}`,
  );
  // คอลัมน์ขวากว้างไม่เกิน 470 (จอ 1280) แถวตัวกรองสองบรรทัด ปุ่มคัดลอกอยู่บรรทัดแรกกับปุ่มส่วนที่นับ กว้างกว่านั้นบรรทัดเดียว (BUGS ข้อ 482.1)
  check(
    `${tag} 206.2 208 482.1 ปุ่มคัดลอกอยู่ขวาสุดของแถวตัวกรอง บรรทัดเดียวกับปุ่มส่วนที่นับ แถวไม่เกินสองบรรทัด (กว้างพอบรรทัดเดียว) ปุ่มซ้อนตามมีไอคอน`,
    look.copyInRow && look.copyRight && look.sameTop && look.rowH <= (look.sideW <= 470 ? 76 : 34) && look.stackIcons,
    JSON.stringify(look),
  );
  check(`${tag} 210 ไม่มีหัวข้อทุกรุ่นเหนือตาราง`, look.noHead, "");
  // 207.1 211 ตอนเลื่อนอยู่บนสุดเห็นหัวคอลัมน์ เลื่อนลงแล้วหัวคอลัมน์ตรึงใต้แถบหัวข้อ
  const stick = await p.evaluate(async () => {
    let sc = document.querySelector(".lst-chart").parentElement;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    sc.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 120));
    const top0 = document.querySelector("[data-lines-table] thead").getBoundingClientRect().bottom;
    // เลื่อนให้พ้นจุดที่หัวคอลัมน์เริ่มตรึง จอสูง 1032 กราฟสูงตามจอ เลื่อนแค่ 900 หัวคอลัมน์ยังไม่ถึงที่ตรึง (BUGS ข้อ 482.1)
    sc.scrollTop = Math.min(
      sc.scrollHeight,
      top0 - document.querySelector("[data-setcard=lines] h3").getBoundingClientRect().bottom + 300,
    );
    await new Promise((r) => setTimeout(r, 120));
    const th = document.querySelector("[data-lines-table] thead th").getBoundingClientRect().top,
      h3 = document.querySelector("[data-setcard=lines] h3").getBoundingClientRect().bottom;
    sc.scrollTop = 0;
    return { top0: Math.round(top0), ih: innerHeight, th: Math.round(th), h3: Math.round(h3) };
  });
  check(
    `${tag} 207.1 211 เลื่อนบนสุดเห็นหัวคอลัมน์ในจอ เลื่อนลงหัวคอลัมน์ตรึงใต้แถบหัวข้อ`,
    stick.top0 <= stick.ih && Math.abs(stick.th - stick.h3) <= 1,
    JSON.stringify(stick),
  );
  // 212 214 214.2 ดูทั้งหมดไม่มีเส้น commit ย่อย ซูมเข้าจน commit ห่างอย่างน้อย 8 จุดเส้นถึงขึ้น บางกว่าเส้นรุ่น มีจุดสี · แถบเลื่อนขึ้นตอนซูม ตอนไม่ซูมจองที่สูงเท่ากัน
  const full0 = await p.evaluate(() => ({
    n: document.querySelectorAll("[data-lines-commit]").length,
    m: document.querySelectorAll("[data-lines-mark]").length,
    ph: Math.round(document.querySelector(".lst-tsph")?.getBoundingClientRect().height ?? -1),
    hint: document.querySelector(".lst-zhint")?.textContent.trim(),
    outOff: document.querySelector("[data-lines-zoomout]").disabled,
  }));
  for (let t = 0; t < 8 && !(await p.$("[data-lines-commit]")); t++) {
    await p.click("[data-lines-zoomin]:visible");
    await p.waitForTimeout(120);
  }
  const cl = await p.evaluate(() => {
    const cs = [...document.querySelectorAll("[data-lines-commit] line")],
      m = document.querySelector("[data-lines-mark] line");
    const xs = cs.map((l) => +l.getAttribute("x1")).sort((a, b) => a - b),
      gaps = xs.slice(1).map((x, i) => x - xs[i]);
    const sc = document.querySelector(".lst-chart [data-tscroll]");
    return {
      n: cs.length,
      dots: document.querySelectorAll("[data-lines-commit] circle").length,
      cw: cs[0] ? parseFloat(getComputedStyle(cs[0]).strokeWidth) : 0,
      mw: m ? parseFloat(getComputedStyle(m).strokeWidth) : 1,
      minGap: gaps.length ? Math.min(...gaps) : 0,
      scrollH: sc ? Math.round(sc.getBoundingClientRect().height) : -1,
    };
  });
  check(
    `${tag} 214 ดูทั้งหมดไม่มีเส้น commit ย่อย มีเส้นรุ่น ปุ่มซูมออกกดไม่ได้ ข้อความบอกวิธีใช้เมาส์`,
    full0.n === 0 && full0.m >= 13 && full0.outOff && full0.hint.startsWith("Ctrl หมุนล้อ"),
    JSON.stringify(full0),
  );
  check(
    `${tag} 212 214 ซูมเข้าแล้วเส้น commit ขึ้น ห่างกันอย่างน้อย 8 จุด บางกว่าเส้นรุ่น ทุกเส้นมีจุดสี`,
    cl.n > 0 && cl.dots === cl.n && cl.cw < cl.mw && cl.minGap >= 7.5,
    JSON.stringify(cl),
  );
  check(
    `${tag} 214.2 แถบเลื่อนตอนซูมสูงเท่าที่จองไว้ตอนไม่ซูม`,
    cl.scrollH > 0 && cl.scrollH === full0.ph,
    `${cl.scrollH} กับ ${full0.ph}`,
  );
  for (let t = 0; t < 10 && !(await p.$eval("[data-lines-zoomout]", (b) => b.disabled)); t++) {
    await p.click("[data-lines-zoomout]:visible");
    await p.waitForTimeout(80);
  }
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
    `${tag} ปุ่มใช้งานจริงเลือกหน้าจอ สไตล์ Rust ข้อมูลภาษา ยอดรวมเท่าผลรวมสี่กลุ่ม กราฟสี่ชั้น`,
    live.on.map((x) => x[0]).join() === "ui,style,rust,langs" && liveSum === n(live.total) && live.areas === 4,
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
