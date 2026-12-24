// ตัวอ่านวิธีตั้งคะแนนบนจอ รันในหน้าเว็บหลัง installLab ห้ามอ้างของข้างนอก (แผน encode ชั้น 4.3) · ผลอยู่ที่ window.__aim
export function installAim() {
  const { said, able, told } = window.__lab,
    /** ข้อความตอนชี้อย่างเดียว ไม่รวมคำบนปุ่ม ไม่งั้นปุ่มที่ไม่บอกเหตุผลก็ดูเหมือนบอก */
    hint = (e) =>
      e
        ? [e, ...e.querySelectorAll("[title], [data-htitle]")]
            .map((x) => x.title || x.dataset.htitle || "")
            .join(" ")
            .trim()
        : "",
    one = (css) => window.__see.all(document, css)[0] ?? null;
  /** ปุ่มหนึ่งปุ่ม มีไหม กดได้ไหม บอกอะไรตอนชี้ */
  const button = (css) => {
    const e = one(css);
    return { มีปุ่ม: !!e, กดได้: able(e), กดอยู่: e?.getAttribute("aria-pressed") === "true", บอก: hint(e) };
  };
  /** กล่องผลของการหา */
  const result = () => {
    const box = one("[data-enc-aim]"),
      at = (name) => box?.querySelector(`[data-enc-aim-${name}]`) ?? null;
    return {
      state: box?.dataset.state ?? null,
      rounds: window.__see
        .all(document, "[data-enc-aim-round]")
        .map((e) => ({ n: +e.dataset.encAimRound, text: said(e) })),
      crf: said(at("crf")),
      got: said(at("got")),
      size: said(at("size")),
      sizeTold: told(at("size")),
      time: said(at("time")),
      why: said(at("why")),
      use: able(at("use")),
    };
  };
  window.__aim = { button, result };
}
