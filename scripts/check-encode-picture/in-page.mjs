// ตัววัดของหน้าต่างปรับภาพ รันในหน้าเว็บหลัง installMeasure ของ check-encode ห้ามอ้างของข้างนอก (BUGS ข้อ 1074 1073) · ผลอยู่ที่ window.__pic
export function installPic(WIN) {
  const FOCUS = "button, input, textarea, [role=switch], [role=slider], [role=tab], [tabindex='0']";
  const round = (n) => Math.round(n * 100) / 100;
  /** กรอบที่ภาพอยู่จริงบนจอ ไม่รวมแถบว่างที่เหลือจาก object-fit · scale คือจุดของจอต่อหนึ่งจุดภาพ */
  const picture = (css) => {
    const img = document.querySelector(css);
    if (!img?.naturalWidth) return null;
    const r = img.getBoundingClientRect(),
      { naturalWidth: w, naturalHeight: h } = img,
      whole = getComputedStyle(img).objectFit === "contain",
      sx = whole ? Math.min(r.width / w, r.height / h) : r.width / w,
      sy = whole ? sx : r.height / h;
    return {
      src: img.getAttribute("src"),
      w,
      h,
      sx,
      sy,
      left: r.left + (r.width - w * sx) / 2,
      top: r.top + (r.height - h * sy) / 2,
      width: w * sx,
      height: h * sy,
      radius: getComputedStyle(img).borderRadius,
      filter: getComputedStyle(img).filter,
    };
  };
  /** เส้นขอบอยู่ห่างจากที่ควรอยู่กี่จุดของจอ ตามเลขที่ให้ */
  const lineOff = (css, before, side, value) => {
    const r = document.querySelector(css)?.getBoundingClientRect(),
      p = picture(before);
    if (!r || !p) return null;
    const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      want = {
        top: p.top + value * p.sy,
        bottom: p.top + p.height - value * p.sy,
        left: p.left + value * p.sx,
        right: p.left + p.width - value * p.sx,
      }[side];
    return round((side === "top" || side === "bottom" ? mid.y : mid.x) - want);
  };
  /** จุดสีมุมกับกลางขอบของภาพ อ่านจากไฟล์ภาพ ไม่ใช่จากจอ */
  const edges = async (css) => {
    const img = document.querySelector(css);
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight }),
      x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const at = (px, py) => Array.from(x.getImageData(px, py, 1, 1).data).slice(0, 3),
      { width: w, height: h } = c;
    return { top: at(w >> 1, 0), bottom: at(w >> 1, h - 1), left: at(0, h >> 1), right: at(w - 1, h >> 1) };
  };

  /** ปุ่ม แท็บ หัวข้อ รายการในดรอปดาวน์ ที่ไม่มีไอคอน (BUGS ข้อ 1073) · สวิตช์ แถบเลื่อน เส้นที่ลาก ช่องพิมพ์ ตัวเลขล้วน ไม่ต้องมี */
  const icons = (css) => {
    const { all, short, seen } = window.__see,
      root = document.querySelector(css);
    if (!root) return [`หา ${css} ไม่เจอ`];
    const need = all(root, "button, [role=tab], [role=option], h2, h3, h4, h5, legend"),
      bad = need
        .filter((e) => !e.matches("[role=switch], [role=slider]") && !e.closest("[data-info], .infob"))
        .filter((e) => !/^[-+\d.,\s%×:]*$/.test(e.textContent) || !e.textContent.trim())
        .filter((e) => ![...e.querySelectorAll("svg")].some((s) => seen(s) && !s.closest("[data-info], .infob")))
        .map((e) => `${e.tagName.toLowerCase()} “${short(e.getAttribute("aria-label") || e.textContent)}” ไม่มีไอคอน`);
    return need.length ? bad : ["ไม่มีปุ่มหรือหัวข้อสักชิ้น"];
  };

  /** หัวหน้าต่าง แท็บ และปุ่ม ที่ข้อความตกเกินหนึ่งบรรทัด */
  const wrapped = (css) => {
    const { all, hasText, lines, short } = window.__see,
      root = document.querySelector(css);
    // หัวของหน้าต่างซ้อนอยู่นอกตัวเนื้อหา
    const heads = [
      ...(root?.closest(".dlg")?.querySelectorAll("h4") ?? []),
      ...all(root ?? document.body, "[role=tab], button"),
    ];
    return heads
      .flatMap((h) => [h, ...h.querySelectorAll("*")])
      .filter((e) => hasText(e) && new Set(lines(e).map((r) => Math.round(r.top / 6))).size > 1)
      .map((e) => `“${short(e.textContent)}” ตก ${new Set(lines(e).map((r) => Math.round(r.top / 6))).size} บรรทัด`);
  };

  /** ช่องนี้ใช้ตัวควบคุมแบบไหน */
  const control = (css) => {
    const e = [...document.querySelectorAll(css)].find(window.__see.seen);
    if (!e) return null;
    const has = (x) => (e.matches(x) ? e : [...e.querySelectorAll(x)].find(window.__see.seen)),
      kinds = {
        flag: has("[role=switch], [role=checkbox], input[type=checkbox]"),
        menu: has(".dd"),
        slider: has("[role=slider], input[type=range]"),
        input: has("input:not([type=checkbox]):not([type=range]), textarea"),
        buttons: has(".seg, [role=radiogroup], [role=group]"),
        button: has("button"),
      };
    return {
      kinds: Object.keys(kinds).filter((k) => kinds[k]),
      off:
        !!e.closest("[aria-disabled=true], [inert], [disabled]") ||
        (has("button, input")?.matches("[aria-disabled=true], :disabled") ?? false),
      on: kinds.flag ? (kinds.flag.checked ?? kinds.flag.getAttribute("aria-checked") === "true") : null,
      value: kinds.input?.value ?? null,
    };
  };

  /** หมวดที่มีจุดสี */
  const lit = (css) =>
    [...document.querySelectorAll(css)]
      .filter((e) => e.hasAttribute("data-on") && e.dataset.on !== "false")
      .map((e) => e.getAttribute("data-pic-tab"));

  /** จดปุ่มที่เคยเห็นกับที่กดแล้วในหน้าต่าง ฉากท้ายสุดเทียบว่ากดครบ */
  const keyOf = (e) => {
    if (e.closest(".infotip, .menu")) return null;
    if (e.matches(".infob, [data-info]")) return null;
    for (let x = e; x && !x.matches(WIN); x = x.parentElement) {
      const d = [...x.attributes].find((a) => a.name.startsWith("data-pic-"));
      if (d) return d.name.slice(9) + (d.value ? `=${d.value}` : "");
    }
    return `ไม่มีชื่อ “${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 40)}”`;
  };
  const told = new Set();
  const tell = (kind, e) => {
    const key = keyOf(e);
    if (!key || told.has(kind + key)) return;
    told.add(kind + key);
    window.__picNote(kind, key);
  };
  let due = 0;
  const scan = () => {
    due = 0;
    for (const e of document.querySelectorAll(`${WIN} :is(${FOCUS})`)) if (window.__see.seen(e)) tell("seen", e);
  };
  new MutationObserver(() => (due ||= setTimeout(scan, 40))).observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
  });
  for (const type of ["click", "input", "keydown", "pointerdown"])
    addEventListener(
      type,
      (ev) => {
        const e = ev.target.closest?.(FOCUS);
        if (e?.closest(WIN)) tell("hit", e);
      },
      true,
    );

  /** เฝ้าภาพหลังระหว่างรอ ภาพหายหรือว่างแม้เฟรมเดียวก็จับได้ */
  const watchBlank = (css) => {
    const bad = [];
    let on = true;
    const look = () => {
      if (!on) return;
      const img = document.querySelector(css);
      if (!img || !img.getAttribute("src") || !img.naturalWidth || img.getBoundingClientRect().width < 10)
        bad.push(!img ? "ไม่มีภาพ" : !img.getAttribute("src") ? "ภาพไม่มีที่อยู่" : "ภาพว่าง");
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    return () => {
      on = false;
      return [...new Set(bad)];
    };
  };
  window.__pic = { picture, lineOff, edges, icons, wrapped, control, lit, watchBlank };
}
