// แผงกรองของหน้าบรรทัดโค้ด ชิปกลุ่ม ปุ่มล้าง และปุ่มเลือกทั้งหมด · แบ่งจาก step-1.mjs ที่ยาวเกินเกณฑ์ (BUGS ข้อ 1179)

export async function filterPanel(ctx) {
  const { st, pairs, check, p, tag } = ctx;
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
  // ชื่อกลุ่มยาว เช่น สร้างไฟล์ทดสอบ เคยตกสองบรรทัดจนหัวท้ายโดนตัด · ชั้นบางเคยโดนเส้นขอบกลบจนมองไม่เห็นสี (BUGS ข้อ 1179)
  const thin = await p.evaluate(() => ({
    wrap: [...document.querySelectorAll("[data-lines-filterpanel] .lst-chip")]
      .filter((c) => c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1)
      .map((c) => c.textContent),
    seams: [...document.querySelectorAll("[data-lines-seam]")].map((e) => e.getAttribute("data-lines-seam")),
  }));
  check(`${tag} 1179 ชิปทุกตัวชื่ออยู่บรรทัดเดียว ไม่ล้น`, !thin.wrap.length, thin.wrap.join(" | "));
  check(
    `${tag} 1179 ชั้นหนามีเส้นคั่น ชั้นบางไม่โดนเส้นขอบกลบ`,
    thin.seams.includes("ui") &&
      thin.seams.includes("rust") &&
      !["care", "gen", "media", "trial"].some((k) => thin.seams.includes(k)),
    thin.seams.join(" "),
  );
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
    names217 ===
      "หน้าจอ,Style,Rust,ข้อความ (JSON),Unit test,ตัวตรวจ,เครื่องมือเทส,ดูแลโค้ด,สร้างข้อมูล,สร้างไฟล์ทดสอบ,ทดลอง,Mockup,เอกสาร",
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
  Object.assign(ctx, { openPop });
}
