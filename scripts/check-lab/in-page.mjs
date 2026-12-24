// ตัวอ่านห้องลองค่ากับคะแนนบนจอ รันในหน้าเว็บหลัง installSee ห้ามอ้างของข้างนอก (แผน encode ชั้น 4.2) · ผลอยู่ที่ window.__lab
export function installLab(KIND) {
  /** ข้อความที่ตาเห็นจริง · innerText ของชิ้นที่ซ่อนอยู่ยังได้ข้อความเต็ม จึงต้องดูกรอบก่อน */
  const said = (e) =>
    e && window.__see.seen(e)
      ? e.innerText
          .replace(/[\u200b\u2060\u00ad]/g, "")
          .replace(/\s+/g, " ")
          .trim()
      : "";
  const able = (e) =>
    !!e && window.__see.seen(e) && e.getAttribute("aria-disabled") !== "true" && !e.disabled && !e.hidden;
  /** ข้อความบนจอกับข้อความตอนชี้ของชิ้นนั้นและลูกของมัน */
  const told = (e) =>
    e
      ? [e, ...e.querySelectorAll("[title], [data-htitle]")]
          .map((x) => x.title || x.dataset.htitle || "")
          .concat(said(e))
          .join(" ")
      : "";

  /** เส้นฐานของตัวหนังสือท้ายชิ้นนี้ วัดด้วยกล่องเปล่าที่วางบนบรรทัดเดียวกัน แล้วเก็บออก */
  const baseline = (node) => {
    const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let text = null;
    while (walk.nextNode()) if (walk.currentNode.data.trim()) text = walk.currentNode;
    const wrap = document.createElement("span"),
      mark = document.createElement("i");
    mark.style.cssText = "display:inline-block;width:0;height:0";
    text.replaceWith(wrap);
    wrap.append(text, mark);
    const { bottom } = mark.getBoundingClientRect();
    wrap.replaceWith(text);
    return Math.round(bottom * 100) / 100;
  };

  /** ทุกแถวบนจอตามลำดับที่เห็น */
  const rows = () =>
    window.__see.all(document, "[data-lab-row]").map((r) => {
      const at = (name) => r.querySelector(`[data-lab-${name}]`);
      return {
        value: r.dataset.labRow,
        state: r.dataset.state,
        text: said(r),
        size: said(at("size")),
        sizeTold: told(at("size")),
        time: said(at("time")),
        why: said(at("why")),
        scores: Object.fromEntries(
          [...r.querySelectorAll("[data-lab-score]")].map((e) => [e.dataset.labScore, said(e)]),
        ),
        shots: window.__see
          .all(r, "[data-lab-shot]")
          .map((e) => (e.matches("img") ? e : e.querySelector("img"))?.src ?? "ไม่มีภาพ"),
        use: able(at("use")),
      };
    });

  /** หน่วยต่อท้ายเลขที่ไม่ใช่คะแนน */
  const UNIT = /^\s*(%|×|x\d|GB|MB|KB|TB|kbps|Mbps|fps|บิต|เฟรม|วินาที|นาที|ชั่วโมง|ชม|ฉาก|ค่า|ระดับ|:|\/)/;
  /**
   * เลขคะแนนบนจอที่ไม่มีชื่อแบบวัดอยู่ข้าง ๆ · scores [{ kind, value }] คือคะแนนทุกตัวที่ Rust ส่งมา
   * ไล่ทุกข้อความใน root ไม่ใช่เฉพาะช่องที่ติดป้าย เลขที่ตรงกับคะแนนตัวไหน ชื่อของแบบนั้นต้องอยู่ในกล่องใกล้ที่สุดที่มีคำอื่น
   */
  const nameless = (css, scores) => {
    const bad = [],
      root = document.querySelector(css);
    let met = 0;
    if (!root) return { met, bad: [`หา ${css} ไม่เจอ`] };
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const { data, parentElement: box } = walk.currentNode;
      if (!window.__see.seen(box)) continue;
      for (const m of data.matchAll(/\d+\.\d{1,3}/g)) {
        if (UNIT.test(data.slice(m.index + m[0].length))) continue;
        const digits = m[0].split(".")[1].length,
          kinds = new Set(scores.filter((s) => s.value.toFixed(digits) === m[0]).map((s) => s.kind));
        if (!kinds.size) continue;
        met++;
        let near = box,
          text = said(near);
        for (let up = 0; up < 4 && near !== root; up++) {
          const next = said(near.parentElement);
          if (Object.values(KIND).some((n) => text.toLowerCase().includes(n.toLowerCase())) || next.length > 220) break;
          near = near.parentElement;
          text = next;
        }
        if (![...kinds].some((k) => text.toLowerCase().includes(KIND[k].toLowerCase())))
          bad.push(`${m[0]} ใน “${text.slice(0, 60)}” ต้องมีชื่อ ${[...kinds].map((k) => KIND[k]).join(" หรือ ")}`);
      }
    }
    return { met, bad };
  };

  /** ข้อความในกล่อง ⓘ ทุกอันที่เห็นใน root รวมกัน */
  const tips = async (css) => {
    const out = [];
    for (const e of window.__see.all(document, `${css} [data-info]`)) {
      e.click();
      await new Promise((r) => setTimeout(r, 60));
      out.push(...[...document.querySelectorAll(".infotip")].map(said));
      e.click();
      await new Promise((r) => setTimeout(r, 30));
    }
    return out.join(" ");
  };
  /** ค่าหลุดที่ลอยอยู่นอกกล่องของมัน เช่น เลข 0 จาก list.length && ใน React · วัดกรอบจับไม่ได้ เห็นด้วยตาเท่านั้น */
  const strays = (css) => {
    const out = [],
      walk = document.createTreeWalker(document.querySelector(css), NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const { data, parentElement: box } = walk.currentNode;
      if (!/^\s*(0|false|true|null|undefined|NaN)\s*$/.test(data) || !window.__see.seen(box)) continue;
      const alone = box.childNodes.length > 1 && !box.closest("[data-lab-value], [role=option], .dd");
      if (alone) out.push(`“${data.trim()}” ลอยอยู่ข้าง “${said(box).slice(0, 40)}”`);
    }
    return out;
  };
  /** ของช่องเดียวกันในทุกแถวที่เสร็จแล้วอยู่คนละแนว คืนชื่อช่องกับตำแหน่ง */
  const crooked = () => {
    const done = window.__see.all(document, '[data-lab-row][data-state="done"]'),
      parts = [
        '[data-lab-shot="0"]',
        '[data-lab-shot="1"]',
        '[data-lab-shot="2"]',
        "[data-lab-size]",
        "[data-lab-time]",
      ];
    return parts.flatMap((css) => {
      const at = done.flatMap((r) => r.querySelector(css)?.getBoundingClientRect().left ?? []);
      return Math.max(...at) - Math.min(...at) > 1.5 ? [`${css} ${at.map(Math.round).join(" ")}`] : [];
    });
  };
  window.__lab = { said, able, told, baseline, rows, nameless, tips, strays, crooked };
}
