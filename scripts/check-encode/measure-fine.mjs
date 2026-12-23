// ข้อวัดระยะกับสีที่ตาเห็นแต่วัดกรอบจับไม่ได้ ของหน้า encode กับหน้าต่างตั้งค่าละเอียด (BUGS ข้อ 1074 1075) · รันในหน้าเว็บหลัง installSee ก่อน installMeasure ห้ามอ้างของข้างนอก
// ผลอยู่ที่ window.__fine ชื่อข้อเป็นชื่อช่อง measure.mjs รวมไปวัดทุกฉาก
export function installFine() {
  const { all, nameOf, ground, light } = window.__see;

  /** สวิตช์ต้องอยู่กึ่งกลางแถวของมัน ห่อด้วยแท็กในบรรทัดแล้วลอยขึ้นสองจุด */
  const switches = (root) =>
    all(root, "[role=switch]").flatMap((e) => {
      const row = e.closest(".enc-keep, .enc-opt, .enc-track, .picf, .adv-row");
      if (!row) return [];
      const mid = (x) => (x.getBoundingClientRect().top + x.getBoundingClientRect().bottom) / 2,
        off = mid(e) - mid(row);
      return Math.abs(off) > 1 ? [`${nameOf(e)} ห่างกลางแถว ${off.toFixed(1)} px`] : [];
    });

  /** พื้นป้ายกับพื้นข้างหลังต้องต่างกันพอให้เห็นขอบ รวมแถวที่เลือกอยู่ */
  const badges = (root) =>
    all(root, ".encpill, .enc-hint").flatMap((e) => {
      const [own, behind] = [ground(e), ground(e.parentElement)];
      if (!own || !behind) return [];
      const [hi, lo] = [light(own), light(behind)].sort((a, b) => b - a),
        ratio = (hi + 0.05) / (lo + 0.05);
      return ratio < 1.04 ? [`${nameOf(e)} “${e.textContent}” ต่างจากพื้น ${ratio.toFixed(3)}`] : [];
    });

  /** ตัวเลขกับหน่วยต้องอยู่บรรทัดเดียวกัน เคยขึ้น 2 ท้ายบรรทัดแล้ว แทร็ก อยู่บรรทัดถัดไป */
  const units = (root) =>
    all(root, "[data-enc-new], .enc-old, [data-adv-why], [data-adv-default], [data-adv-over]").flatMap((e) => {
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
        spots = [];
      while (walk.nextNode()) for (let i = 0; i < walk.currentNode.length; i++) spots.push([walk.currentNode, i]);
      const top = (at) => {
        const r = document.createRange();
        r.setStart(...spots[at]);
        r.setEnd(spots[at][0], spots[at][1] + 1);
        return r.getBoundingClientRect().top;
      };
      return [...e.textContent.matchAll(/[\d.,]+\s(แทร็ก|kbps|ch|บิต|fps)/g)]
        .filter((m) => Math.abs(top(m.index) - top(m.index + m[0].length - 1)) > 4)
        .map((m) => `${nameOf(e)} “${m[0]}” ขาดคนละบรรทัด`);
    });

  /** ค่าที่โปรแกรมเขียนเองสั้นพอเห็นครบเสมอ มีข้อความเต็มตอนชี้แล้วก็ยังห้ามตัด เคยขึ้นแค่ AAC 192 k */
  const values = (root) =>
    all(root, ".enc-link [data-elip], [data-adv-in] [data-dd-text]").flatMap((e) =>
      e.scrollWidth > e.clientWidth + 1 ? [`“${e.textContent}” ขาดไป ${e.scrollWidth - e.clientWidth} px`] : [],
    );
  /** แถบบอกของที่เจอในต้นฉบับเรื่องเดียว บรรทัดสุดท้ายต้องไม่เหลือคำเดียว */
  const tails = (root) =>
    all(root, "[data-enc-found] > span, [data-adv-why] > span, .adv-say").flatMap((e) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      const note = e.querySelector(":scope > small");
      if (note) r.setEndBefore(note);
      const rows = [...r.getClientRects()].filter((x) => x.width > 1),
        last = Math.max(...rows.map((x) => x.top)),
        wide = (list) => Math.max(...list.map((x) => x.right)) - Math.min(...list.map((x) => x.left)),
        end = rows.filter((x) => Math.abs(x.top - last) < 4),
        rest = rows.filter((x) => Math.abs(x.top - last) >= 4);
      return rest.length && wide(end) < 30 ? [`${nameOf(e)} “${e.textContent}” คำท้ายตกบรรทัดคำเดียว`] : [];
    });

  window.__fine = {
    สวิตช์กลางแถว: switches,
    ป้ายไม่กลืนพื้น: badges,
    ตัวเลขไม่ขาดจากหน่วย: units,
    ค่าที่ตั้งเห็นครบ: values,
    คำท้ายไม่ตกคำเดียว: tails,
  };
}
