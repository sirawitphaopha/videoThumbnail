// step-2 · ส่วนหนึ่งของ check-line-stats-ui.mjs เนื้อในวงวนบรรทัด 338 ถึง 636 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกทุกช่วงตามลำดับในวงวนเดิม ชื่อที่ใช้ร่วมกันส่งผ่านกล่อง ctx · ผลเหมือนตอนอยู่ไฟล์เดียว

export async function step2(ctx) {
  const { check, p, tag } = ctx;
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
}
