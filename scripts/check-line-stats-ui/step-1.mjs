// step-1 · ส่วนหนึ่งของ check-line-stats-ui.mjs เนื้อในวงวนบรรทัด 46 ถึง 337 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกทุกช่วงตามลำดับในวงวนเดิม ชื่อที่ใช้ร่วมกันส่งผ่านกล่อง ctx · ผลเหมือนตอนอยู่ไฟล์เดียว

export async function step1(ctx) {
  const { H, ROOT, URL, W, b, check, join, n, readFileSync } = ctx;
  const p = await b.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  const open = async (tone) => {
    await p.goto(URL);
    await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
    await p.waitForTimeout(2200);
    await p.evaluate(() => {
      try {
        localStorage.removeItem("lines-filter");
      } catch {
        /* */
      }
    });
    if (tone) await p.evaluate((t) => window.__applyTone(t), tone);
    await p.evaluate(() =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
        .click(),
    );
    await p.waitForSelector("[data-setnav=lines]");
    await p.click("[data-setnav=lines]");
    await p.waitForSelector("[data-lines-chart] > svg");
    await p.waitForTimeout(300);
  };
  await open();
  const tag = `${W}×${H}`;
  const st = await p.evaluate(() => {
    const card = document.querySelector("[data-setcard=lines]");
    const now = document.querySelector("[data-lines-row=now]"),
      cells = now ? [...now.cells].map((c) => c.innerText) : [];
    return {
      inAbout: [...document.querySelectorAll(".setnav-g")]
        .find((g) => g.querySelector("[data-setnav=lines]"))
        ?.querySelector(".setnav-t")?.textContent,
      visible: card && !card.hidden,
      total: document.querySelector("[data-lines-total] .lst-count")?.dataset.v,
      since: document.querySelector("[data-lines-since] .lst-count")?.dataset.v,
      rowTotal: cells[2],
      rowDelta: cells[3],
      rows: document.querySelectorAll("[data-lines-table] tbody tr").length,
      marks: document.querySelectorAll("[data-lines-mark]").length,
      areas: document.querySelectorAll("[data-lines-area]").length,
      overflow: card.scrollWidth - card.clientWidth,
      descLines: Math.round(
        card.querySelector("[data-lines-desc]").getBoundingClientRect().height /
          parseFloat(getComputedStyle(card.querySelector("[data-lines-desc]")).lineHeight),
      ),
      tiles: [...document.querySelectorAll(".lst-tile")]
        .filter((t) => t.getClientRects().length)
        .map((t) => Math.round(t.getBoundingClientRect().height)),
      dots: (card.innerText.match(/·/g) ?? []).length,
      chips: [...document.querySelectorAll(".lst-chip")].map((c) => {
        const r = c.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom];
      }),
      labels: [...document.querySelectorAll(".lst-mlab")].map((t) => {
        const r = t.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom];
      }),
    };
  });
  const hit = (a, c) => a[0] < c[2] - 0.5 && c[0] < a[2] - 0.5 && a[1] < c[3] - 0.5 && c[1] < a[3] - 0.5;
  const pairs = (L) => L.some((a, i) => L.slice(i + 1).some((c) => hit(a, c)));
  check(
    `${tag} หัวข้อบรรทัดโค้ดอยู่กลุ่มเกี่ยวกับ เปิดแล้วเห็นการ์ด กราฟ ไม่มีข้อผิดพลาดในหน้า`,
    st.inAbout === "เกี่ยวกับ" && st.visible && st.areas === 9 && !errs.length,
    errs.join(" | "),
  );
  check(
    `${tag} ตัวเลขสรุปตรงกับแถว ตอนนี้ ในตาราง`,
    n(st.total) === n(st.rowTotal) && n(st.since) === n(st.rowDelta) && n(st.total) > 50000,
    `${st.total} ${st.rowTotal} ${st.since} ${st.rowDelta}`,
  );
  check(
    `${tag} ตารางมีแถวตอนนี้ ทุกรุ่น และ commit แรก หมุดรุ่นครบในกราฟ`,
    st.rows >= 15 && st.marks >= 13,
    `${st.rows} แถว ${st.marks} หมุด`,
  );
  check(
    `${tag} ไม่ล้นแนวนอน ปุ่มกรองไม่ซ้อนกัน ป้ายรุ่นไม่ซ้อนกัน ตัวเลขสามช่องสูงเท่ากัน`,
    st.overflow <= 0 && !pairs(st.chips) && !pairs(st.labels) && new Set(st.tiles).size === 1,
    JSON.stringify({ o: st.overflow, t: st.tiles }),
  );
  // 481 รุ่นเด่น 0.13.10 กับหลักไมล์ตัวโปรแกรมครบแสนบรรทัด (นับกลุ่ม live ทุกชนิดบรรทัด commit แรกที่ถึง)
  const js481 = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"));
  const live481 = js481.groups.filter((g) => g.live).map((g) => g.id);
  const exp481 = js481.points.findIndex(
    (q) => live481.reduce((a, g) => a + (q.n[g] ? q.n[g][0] + q.n[g][1] + q.n[g][2] : 0), 0) >= 100000,
  );
  const hot = await p.evaluate(() => {
    const ln = document.querySelector("[data-lines-mark='0.13.10']"),
      lb = document.querySelector(".lst-mlab.hot"),
      cs = ln && getComputedStyle(ln);
    const other = document.querySelector(".lst-mark:not(.hot)"),
      oc = other && getComputedStyle(other);
    const ms = document.querySelector("[data-lines-milestone='100000']"),
      mt = ms?.querySelector("text"),
      md = ms?.querySelector("circle");
    const svg = document.querySelector("[data-lines-chart] > svg").getBoundingClientRect(),
      r = mt?.getBoundingClientRect();
    const box = (e) => {
      const q = e.getBoundingClientRect();
      return [q.left, q.top, q.right, q.bottom];
    };
    return {
      hotN: document.querySelectorAll("[data-lines-hot]").length,
      isHot: !!ln?.classList.contains("hot"),
      dash: cs?.strokeDasharray,
      sw: parseFloat(cs?.strokeWidth ?? "0"),
      op: cs?.opacity,
      stroke: cs?.stroke,
      otherStroke: oc?.stroke,
      otherSw: parseFloat(oc?.strokeWidth ?? "0"),
      lab: lb?.textContent,
      labW: lb && getComputedStyle(lb).fontWeight,
      ms: !!ms,
      msI: Number(ms?.dataset.linesMilestoneI ?? -1),
      msText: mt?.textContent ?? "",
      dot: !!md,
      inSvg: !!r && r.left >= svg.left && r.right <= svg.right && r.top >= svg.top && r.bottom <= svg.bottom,
      mbox: mt ? box(mt) : null,
      labs: [...document.querySelectorAll(".lst-mlab")].map(box),
    };
  });
  check(
    `${tag} 481 รุ่น 0.13.10 เส้นทึบหนา 2 สีต่างจากเส้นรุ่นอื่น เลขรุ่นตัวหนาขึ้นแถวบน มีรุ่นเด่นรุ่นเดียว`,
    hot.hotN === 1 &&
      hot.isHot &&
      (hot.dash === "none" || !hot.dash) &&
      hot.sw === 2 &&
      hot.op === "1" &&
      hot.stroke !== hot.otherStroke &&
      hot.otherSw === 1 &&
      hot.lab === "0.13.10" &&
      Number(hot.labW) >= 800,
    JSON.stringify(hot),
  );
  check(
    `${tag} 481 ป้ายตัวโปรแกรมครบแสนบรรทัดอยู่ commit แรกที่กลุ่มตัวโปรแกรมถึงแสน (${js481.points[exp481]?.h}) มีจุดทอง อยู่ในกรอบกราฟ ไม่ทับเลขรุ่น`,
    exp481 > 0 &&
      hot.ms &&
      hot.msI === exp481 &&
      hot.msText === "★ ตัวโปรแกรมครบแสนบรรทัด" &&
      hot.dot &&
      hot.inSvg &&
      !hot.labs.some((l) => hit(l, hot.mbox)),
    JSON.stringify({ exp481, ...hot, labs: hot.labs.length }),
  );
  check(
    `${tag} คำอธิบายใต้หัวข้ออยู่บรรทัดเดียว และไม่มีจุดกลางในข้อความ`,
    st.descLines === 1 && st.dots === 0,
    `${st.descLines} บรรทัด จุดกลาง ${st.dots}`,
  );

  // BUGS ข้อ 204 ถึง 204.3 การ์ดไม่ยืด ปุ่มเดียวกางแผงชิป สามคอลัมน์ ชิปไม่มีพื้นสี หัวข้อสูงเท่าแท็บแรก เลขรวมสีหลักของโทน
  const openPop = async () => {
    if (!(await p.$("[data-lines-filterpanel]"))) await p.click("[data-lines-filterbtn]");
    await p.waitForTimeout(150);
  };
  const fb = await p.evaluate(() => {
    const b = document.querySelector("[data-lines-filterbtn]");
    return { t: b.innerText.trim(), partial: b.classList.contains("partial"), ic: !!b.querySelector("svg") };
  });
  check(
    `${tag} 204.1 205.4.1 205.4.2 208 ปิดแผงอยู่ไม่เห็นชิป ปุ่มเดียวชื่อ ส่วนที่นับ มีไอคอน นับครบไม่มีจุดสี`,
    st.chips.length === 0 && fb.t === "ส่วนที่นับ" && !fb.partial && fb.ic,
    JSON.stringify({ chips: st.chips.length, ...fb }),
  );
  await openPop();
  const pop = await p.evaluate(() => {
    const pn = document.querySelector("[data-lines-filterpanel]"),
      r = pn.getBoundingClientRect();
    const gl = [...pn.querySelectorAll("[data-lines-group]")].map((c) => Math.round(c.getBoundingClientRect().left));
    const kl = [...pn.querySelectorAll("[data-lines-kind]")].map((c) => Math.round(c.getBoundingClientRect().left));
    const on = getComputedStyle(pn.querySelector(".lst-chip.on"));
    const vars = getComputedStyle(document.documentElement);

    const chips = [...pn.querySelectorAll(".lst-chip")].map((c) => {
      const q = c.getBoundingClientRect();
      return [q.left, q.top, q.right, q.bottom];
    });
    return {
      inView: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      cols: new Set(gl).size,
      kcols: new Set(kl).size,
      sameCols: kl.every((x) => gl.includes(x)),
      bg: on.backgroundColor,
      bd: on.borderTopColor,
      win2: vars.getPropertyValue("--win2").trim(),
      soft: vars.getPropertyValue("--accent-soft").trim(),
      heads: [...pn.querySelectorAll(".lst-fhead")].map((h) => h.firstChild.textContent.trim()),
      chips,
      segW: Math.round(pn.querySelector(".seg[aria-label='เลือกกลุ่มที่นับ']").getBoundingClientRect().width),
      innerW: Math.round(
        pn.clientWidth - parseFloat(getComputedStyle(pn).paddingLeft) - parseFloat(getComputedStyle(pn).paddingRight),
      ),
    };
  });
  // ชิปที่ไม่ได้เลือก กดเอาติ๊กออกจริงแล้วรอหน้าวาดใหม่ เอาเมาส์ออกก่อนวัด (ของเดิมวัดในจังหวะเดียวกับกด หน้ายังไม่วาดใหม่ ได้สีของชิปที่เลือก BUGS ข้อ 482.1)
  await p.click("[data-lines-filterpanel] [data-lines-group=style]");
  await p.mouse.move(2, 2);
  await p.waitForTimeout(200);
  Object.assign(
    pop,
    await p.evaluate(() => {
      const c = getComputedStyle(document.querySelector("[data-lines-filterpanel] [data-lines-group=style]"));
      return {
        offBg: c.backgroundColor,
        offBd: c.borderTopColor,
        offOn: document.querySelector("[data-lines-filterpanel] [data-lines-group=style]").classList.contains("on"),
      };
    }),
  );
  await p.click("[data-lines-filterpanel] [data-lines-group=style]");
  await p.mouse.move(2, 2);
  await p.waitForTimeout(150);
  check(
    `${tag} 204.1.1 แผงอยู่ในจอ ชิปกลุ่มสามคอลัมน์ ชิปชนิดอยู่คอลัมน์เดียวกัน ไม่ซ้อนกัน มีหัวสองส่วน`,
    pop.inView &&
      pop.cols === 3 &&
      pop.kcols === 3 &&
      pop.sameCols &&
      !pairs(pop.chips) &&
      pop.heads.join() === "ช่วงเวลา,ชุดกลุ่ม,กลุ่มที่นับ,ชนิดบรรทัด",
    JSON.stringify({ ...pop, chips: pop.chips.length }),
  );
  check(
    `${tag} 205.3 205.3.2 ปุ่มชุดกลุ่มอยู่บนสุดของแผง กว้างเต็มแผง ไม่เว้นที่ฝั่งขวา`,
    Math.abs(pop.segW - pop.innerW) <= 1,
    `${pop.segW} กับ ${pop.innerW}`,
  );
  // 216 ปุ่มล้างทั้งหมดเอาติ๊กออกทุกกลุ่ม บอกว่ายังไม่ได้เลือก ชิปขนาดเท่าเดิม แล้วกดชุดทั้งหมดคืน · 217 ชื่อกลุ่มทับศัพท์เป็นภาษาอังกฤษ
  const before216 = await p.evaluate(() =>
    [...document.querySelectorAll("[data-lines-filterpanel] .lst-chip")]
      .map((c) => Math.round(c.getBoundingClientRect().width) + "x" + Math.round(c.getBoundingClientRect().height))
      .join(),
  );
  const names217 = await p.evaluate(() =>
    [...document.querySelectorAll("[data-lines-filterpanel] [data-lines-group]")]
      .map((c) => c.childNodes[1]?.textContent ?? "")
      .join(),
  );
  await p.click("[data-lines-clear]");
  await p.waitForTimeout(150);
  const c216 = await p.evaluate(() => ({
    on: document.querySelectorAll("[data-lines-filterpanel] .lst-chip.on[data-lines-group]").length,
    note: !!document.querySelector("[data-lines-nogroup]"),
    dis: document.querySelector("[data-lines-clear]").disabled,
    sizes: [...document.querySelectorAll("[data-lines-filterpanel] .lst-chip")]
      .map((c) => Math.round(c.getBoundingClientRect().width) + "x" + Math.round(c.getBoundingClientRect().height))
      .join(),
  }));
  // 231 ล้างทุกกลุ่มแล้วเลือกกลับ ตัวหนังสือแกนตั้งไม่ซ้ำ ไม่ค้างทับเลขอื่น
  const axisTxt = () =>
    p.evaluate(() =>
      [...document.querySelectorAll(".lst-chart svg text.lst-axis")]
        .map((t) => t.textContent)
        .filter((t) => /^[\d,]+$/.test(t)),
    );
  const ax0 = await axisTxt();
  await p.locator("[data-lines-filterpanel] .seg[aria-label='เลือกกลุ่มที่นับ'] button", { hasText: "ทั้งหมด" }).click();
  await p.waitForTimeout(150);
  const ax1 = await axisTxt();
  check(
    `${tag} 231 ล้างทุกกลุ่มแล้วขีดแกนตั้งไม่ซ้ำ เลือกกลับแล้วไม่มีตัวหนังสือแกนค้าง`,
    new Set(ax0).size === ax0.length && new Set(ax1).size === ax1.length && !ax1.includes("1"),
    JSON.stringify({ ax0, ax1 }),
  );
  check(
    `${tag} 216 กดล้างทั้งหมดไม่เหลือกลุ่มที่ติ๊ก บอกว่ายังไม่ได้เลือก ปุ่มล้างกดไม่ได้ ชิปขนาดเท่าเดิม`,
    c216.on === 0 && c216.note && c216.dis && c216.sizes === before216,
    JSON.stringify(c216),
  );
  check(
    `${tag} 217 ชื่อกลุ่มทับศัพท์เป็นภาษาอังกฤษ`,
    names217 === "หน้าจอ,Style,Rust,ข้อมูลภาษา,Rust test,ตัวตรวจ,Other scripts,Mockup,เอกสาร",
    names217,
  );
  const clear = (c) => /rgba\(0, 0, 0, 0\)|transparent/.test(c);
  check(
    `${tag} 204.1.2.1 ชิปที่เลือกมีแค่กรอบ ไม่มีพื้นหลัง ชิปที่ไม่ได้เลือกโปร่งทั้งกรอบและพื้น`,
    !clear(pop.bd) && clear(pop.bg) && !pop.offOn && clear(pop.offBg) && clear(pop.offBd),
    JSON.stringify({ bg: pop.bg, bd: pop.bd, off: pop.offBg }),
  );
  await p.keyboard.press("Escape");
  await p.waitForTimeout(150);
  check(`${tag} 204.1 กด Esc แผงหุบ`, !(await p.$("[data-lines-filterpanel]")), "");
  Object.assign(ctx, { open, openPop, p, tag });
}
