// ตัววัดหน้าตาของหน้า encode (BUGS ข้อ 1069) · วัดเป็นตัวเลขแล้วคืนรายการที่ผิดเป็นข้อความ ว่างคือไม่มีที่ผิด
// installMeasure รันในหน้าเว็บหลัง installSee (measure-base.mjs) ห้ามอ้างของข้างนอก · ผลอยู่ที่ window.__measure

export function installMeasure() {
  const {
    FOCUS,
    NO_HINT,
    style,
    hasText,
    lines,
    short,
    nameOf,
    meet,
    windowOf,
    inView,
    size,
    px,
    all,
    pairs,
    nested,
    light,
    over,
    rgba,
    ground,
  } = window.__see;

  function overflow(root) {
    const bad = [],
      extra = document.documentElement.scrollWidth - innerWidth;
    if (extra > 0) bad.push(`ทั้งหน้าเลื่อนขวาได้ ${px(extra)}`);
    for (const e of [root, ...all(root, "*")])
      if (/auto|scroll/.test(style(e).overflowX) && e.scrollWidth > e.clientWidth + 1)
        bad.push(`${nameOf(e)} เลื่อนขวาได้ ${px(e.scrollWidth - e.clientWidth)}`);
    for (const e of all(root, `${FOCUS}, [data-enc-row], [data-enc-out], [data-enc-problem]`)) {
      const r = e.getBoundingClientRect(),
        w = windowOf(e);
      if (r.right > w.right + 1) bad.push(`${nameOf(e)} ล้นขวา ${px(r.right - w.right)}`);
      if (r.left < w.left - 1) bad.push(`${nameOf(e)} ล้นซ้าย ${px(w.left - r.left)}`);
    }
    return bad;
  }

  function overlap(root) {
    const bad = [];
    pairs(all(root, FOCUS).filter(inView), (a, b) => {
      if (nested(a, b)) return;
      // ชิ้นในบรรทัดที่ตกสองบรรทัด กรอบรวมกินที่ของข้าง ๆ ทั้งที่ไม่ได้ทับ เทียบทีละบรรทัด
      const hit = [...a.getClientRects()]
        .flatMap((x) => [...b.getClientRects()].map((y) => size(meet(x, y))))
        .find(({ w, h }) => w > 1.5 && h > 1.5);
      if (hit) bad.push(`${nameOf(a)} ทับ ${nameOf(b)} ${Math.round(hit.w)} × ${Math.round(hit.h)}`);
    });
    return bad;
  }

  /** ตัดท้ายด้วยจุดสามจุดได้ เมื่อชี้แล้วเห็นเต็ม */
  function cut(root) {
    const bad = [];
    for (const e of all(root, "*").filter(hasText)) {
      const row = lines(e),
        t = {
          top: Math.min(...row.map((r) => r.top)),
          right: Math.max(...row.map((r) => r.right)),
          bottom: Math.max(...row.map((r) => r.bottom)),
        },
        told = e.closest("[title], [data-htitle], [data-elip]");
      for (let x = e; x && root.contains(x); x = x.parentElement) {
        const s = style(x),
          b = x.getBoundingClientRect();
        if (/auto|scroll/.test(s.overflowX + s.overflowY)) break;
        const wide = /hidden|clip/.test(s.overflowX) && t.right > b.right + 1.5,
          tall = /hidden|clip/.test(s.overflowY) && (t.bottom > b.bottom + 3 || t.top < b.top - 3);
        if (wide && told) break;
        if (!wide && !tall) continue;
        bad.push(`${nameOf(e)} ${wide ? `ตัดขวา ${px(t.right - b.right)} ชี้แล้วไม่เห็นชื่อเต็ม` : "ตัดบนล่าง"}`);
        break;
      }
    }
    return bad;
  }

  function textOverlap(root) {
    const bad = [],
      rects = all(root, "*")
        .filter((e) => hasText(e) && !e.closest(NO_HINT))
        .flatMap((e) => lines(e).map((r) => ({ e, r: meet(r, windowOf(e, true)) })))
        .filter(({ r }) => size(r).w > 2 && size(r).h > 4);
    pairs(rects, (a, b) => {
      if (a.e === b.e) return;
      const { w, h } = size(meet(a.r, b.r));
      if (w > 3 && h > 7) bad.push(`“${short(a.e.textContent)}” ทับ “${short(b.e.textContent)}” ${px(w)}`);
    });
    return bad;
  }

  function covered(root) {
    const bad = [];
    for (const e of all(root, FOCUS).filter(inView)) {
      const r = e.getBoundingClientRect(),
        hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      if (!hit || !nested(e, hit)) bad.push(`${nameOf(e)} โดน ${hit ? nameOf(hit) : "ของนอกจอ"} ทับ`);
    }
    return bad;
  }

  /** ค่าหลุดกับเครื่องหมายที่ห้ามใช้บนจอ ชื่อไฟล์กับชื่อแทร็กเป็นของผู้ใช้ ไม่นับ */
  function words(root) {
    const theirs = "[data-enc-title], [data-enc-dir], [data-enc-audio], [data-enc-sub]",
      bad = [];
    for (const e of all(root, "*").filter(hasText)) {
      const text = [...e.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.data)
        .join(" ");
      if (/undefined|NaN|\[object|Infinity|\bnull\b/.test(text)) bad.push(`ค่าหลุด ${short(text, 60)}`);
      if (/[·?]/.test(text) && !e.closest(theirs)) bad.push(`เครื่องหมายที่ห้ามใช้ ${short(text, 60)}`);
      if (/\b(tha|jpn|eng|und)\b/.test(text) && !e.closest(theirs)) bad.push(`รหัสภาษาแทนชื่อภาษา ${short(text, 60)}`);
    }
    return bad;
  }

  function contrast(root) {
    const bad = new Set();
    for (const e of all(root, "*").filter(hasText)) {
      if (e.closest(`[aria-disabled=true], [disabled], .off, ${NO_HINT}`)) continue;
      const bg = ground(e);
      if (!bg) continue;
      const [hi, lo] = [light(over(rgba(style(e).color), bg)), light(bg)].sort((a, b) => b - a),
        ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 3) bad.add(`${nameOf(e)} “${short(e.textContent)}” ${ratio.toFixed(2)}`);
    }
    return [...bad];
  }

  /** จุดที่ต้องมีไอคอนนำหน้าคำ (BUGS ข้อ 1073 พี่กันสั่งห้ามตกหล่น) · แผงแปลงเสียงเป็นของกลางของหน้าอื่นด้วย ไม่นับ */
  const NEED =
    ".enc-sec > h3, .enc-target, .enc-out dt, .enc-keep, .enc-qlabel, .enc-opt, .enc-count > *, .encpill, .encrow-why, .enc-dir-k, .enc-dlgt, .dlg > h4, .enc-problems > li, .dd, .opt, .enc-chip, .seg button, .enc-link, .btn";
  /** ปุ่มคำอธิบายที่อยู่ท้ายคำ ไม่ใช่ไอคอนของเรื่องนั้น */
  const TIP = "[data-info]";
  function icons(root) {
    const bad = [];
    for (const e of all(root, `${NEED}, button`)) {
      if (e.closest(TIP) || e.matches("[role=switch]")) continue;
      const dlg = e.closest(".dlg");
      if (dlg && !dlg.querySelector("[data-enc-dlg]")) continue;
      const mark = all(e, "svg").find((s) => !s.closest(TIP)),
        word = [e, ...all(e, "*")].find((x) => hasText(x) && !x.closest(TIP));
      if (!mark) bad.push(`${nameOf(e)} “${short(e.textContent)}” ไม่มีไอคอน`);
      else if (mark.getBoundingClientRect().width < mark.getBoundingClientRect().height - 1)
        bad.push(`${nameOf(e)} “${short(e.textContent)}” ไอคอนโดนบีบ ${px(mark.getBoundingClientRect().width)}`);
      else if (
        word &&
        e.matches(NEED) &&
        word.getBoundingClientRect().left < mark.getBoundingClientRect().left - 1 &&
        !word.contains(mark)
      )
        bad.push(`${nameOf(e)} “${short(e.textContent)}” ไอคอนไม่ได้อยู่หน้าคำ`);
    }
    return bad;
  }

  /** ของที่กาง จิ้ม 100 จุดทั่วแผง ต้องโดนตัวมันเอง และอยู่ในจอทั้งแผง */
  function poke(root) {
    const r = root.getBoundingClientRect(),
      bad = [],
      hits = Array.from({ length: 100 }, (_, i) => {
        const x = r.left + (r.width * ((i % 10) + 0.5)) / 10,
          y = r.top + (r.height * (Math.floor(i / 10) + 0.5)) / 10;
        return document.elementFromPoint(x, y);
      }).filter((hit) => !hit || !(root.contains(hit) || hit.closest("[class*=ovbar], [class*=ov-]")));
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)
      bad.push(`ล้นจอ ซ้าย ${px(r.left)} บน ${px(r.top)} ขวา ${px(r.right)} ล่าง ${px(r.bottom)}`);
    if (hits.length) bad.push(`โดนทับ ${hits.length} จาก 100 จุด โดย ${hits[0] ? nameOf(hits[0]) : "ของนอกจอ"}`);
    return bad;
  }

  const LAYOUT = {
    ไม่ล้น: overflow,
    ปุ่มไม่ทับกัน: overlap,
    ข้อความไม่โดนตัด: cut,
    ข้อความไม่ทับกัน: textOverlap,
    กดถึงทุกปุ่มที่เห็น: covered,
    ข้อความถูกกฎ: words,
    ตัวหนังสืออ่านออก: contrast,
    ไอคอนครบทุกจุด: icons,
    ...window.__fine,
  };
  /** วัดครบทุกข้อของกล่องหนึ่ง · หากล่องไม่เจอนับเป็นผิดทุกข้อ */
  const layout = (css) => {
    const root = document.querySelector(css);
    return Object.entries(LAYOUT).map(([name, f]) => [name, root ? f(root) : [`หา ${css} ไม่เจอ`]]);
  };
  window.__measure = {
    layout,
    poke: (css) => {
      const root = document.querySelector(css);
      return root ? poke(root) : [`หา ${css} ไม่เจอ`];
    },
  };
}
