// ไล่ปุ่มกับหัวข้อที่ไม่มีไอคอนนำหน้าคำ ใช้ร่วมกันทุกหน้าของระบบ encode (BUGS ข้อ 1073 1073.1 พี่กันสั่งห้ามตกหล่น)
// ปุ่มทุกปุ่มที่เห็นถูกไล่เองโดยไม่ต้องใส่ชื่อ · need คือหัวข้อ ป้าย ชื่อช่อง ที่ไม่ใช่ปุ่มแต่ต้องมีไอคอนด้วย
// วงหมุนตอนกำลังทำนับเป็นไอคอน · skip คือของที่เป็นรูปหรือเส้นอยู่แล้ว เช่น ภาพเล็กในแถบ บล็อกฉากบนเส้นเวลา
/** รันในหน้า คืนรายชื่อจุดที่ขาด ว่างแปลว่าครบ */
export function missingIcons({ root, need = "", skip = "" }) {
  const TIP = "[data-info]",
    box = document.querySelector(root),
    out = [];
  if (!box) return [`หา ${root} ไม่เจอ`];
  const short = (e) =>
      (e.textContent.trim().replace(/\s+/g, " ") || e.title || e.ariaLabel || e.className).slice(0, 40),
    seen = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden",
    hasText = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  for (const e of box.querySelectorAll(["button", need].filter(Boolean).join(", "))) {
    if (!seen(e) || e.closest(TIP) || e.matches("[role=switch], [role=checkbox]") || (skip && e.closest(skip)))
      continue;
    const mark = [...e.querySelectorAll("svg, img, .spinner")].find((s) => !s.closest(TIP) && seen(s)),
      word = [e, ...e.querySelectorAll("*")].find((x) => hasText(x) && !x.closest(TIP));
    if (!mark) out.push(`${short(e)} ไม่มีไอคอน`);
    else {
      const r = mark.getBoundingClientRect();
      if (r.width < r.height - 1) out.push(`${short(e)} ไอคอนโดนบีบ`);
      else if (need && e.matches(need) && word && !word.contains(mark)) {
        // ไอคอนใหญ่เหนือข้อความของหน้าว่างไม่นับ ดูเฉพาะที่อยู่บรรทัดเดียวกัน
        const w = word.getBoundingClientRect();
        if (w.left < r.left - 1 && w.top < r.bottom && r.top < w.bottom) out.push(`${short(e)} ไอคอนไม่ได้อยู่หน้าคำ`);
      }
    }
  }
  return out;
}
