// ขนาดและส่วนของภาพหลังตัด หมุน ปรับสัดส่วน ย่อ เติมขอบ ของ Rust จำลอง กับข้อที่ขัดกันของการปรับภาพ (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 1)
// ลำดับเดียวกับ Rust ตัดขอบ → หมุน → สัดส่วนกับย่อ → เติมขอบ · รันในหน้าเว็บก่อน simCheck ห้ามอ้างของข้างนอก
export function simShape(S) {
  const plain = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  /** ช่องที่ไม่มีใช้ค่าตั้งต้นที่แปลว่าปิด แบบเดียวกับ serde default */
  const fill = (off, on) => {
    if (on === undefined) return structuredClone(off);
    if (!plain(off) || !plain(on)) return on;
    return Object.fromEntries(Object.keys(off).map((k) => [k, fill(off[k], on[k])]));
  };
  S.filtersOf = (spec) => fill(S.filtersOff, spec.picture.filters);
  S.fullSpec = (spec) => {
    const copy = structuredClone(spec);
    copy.picture.filters = S.filtersOf(copy);
    copy.video.device ??= "";
    return copy;
  };

  const even = (n) => Math.max(2, Math.round(n / 2) * 2),
    down = (n) => Math.max(2, Math.floor(n / 2 + 1e-6) * 2),
    ratio = (text) => {
      const [a, b] = (text || "").split(":").map(Number);
      return a > 0 && b > 0 ? a / b : 0;
    },
    byShort = (r, s) => (r < 1 ? { w: even(s), h: even(s / r) } : { w: even(s * r), h: even(s) }),
    limit = (short, natural, enlarge) => (!short ? natural : enlarge ? short : Math.min(short, natural));

  /** ภาพของต้นฉบับหลังหมุนตามป้ายในไฟล์ จุดภาพของขอบที่ตัดนับจากตรงนี้ */
  S.frameOf = (v) => {
    const sar = ratio(v.sar) || 1;
    return v.rotation % 180 ? { w: v.height, h: v.width, sar: 1 / sar } : { w: v.width, h: v.height, sar };
  };

  /** สูตรเดียวกับ plan() ใน vencode/filters.rs · view คือส่วนที่เหลือหลังตัดให้ได้สัดส่วน inner คือที่วางภาพเมื่อเติมขอบ */
  S.shapeOf = (spec, src, crop = null) => {
    const f = S.filtersOf(spec),
      { short, aspect, aspectFit } = spec.picture,
      full = S.frameOf(src.video),
      cut = {
        x: crop?.left ?? 0,
        y: crop?.top ?? 0,
        w: full.w - (crop?.left ?? 0) - (crop?.right ?? 0),
        h: full.h - (crop?.top ?? 0) - (crop?.bottom ?? 0),
      },
      side = f.rotate % 180 !== 0,
      w = side ? cut.h : cut.w,
      h = side ? cut.w : cut.h,
      sar = side ? 1 / full.sar : full.sar,
      sw = w * sar,
      r = ratio(aspect),
      whole = { x: 0, y: 0, w, h },
      halved = ["", "420", "422"].includes(spec.video.chroma) && src.video.chroma !== "444";
    let size,
      view = whole,
      inner = null;
    if (r && ["pad", "blur"].includes(aspectFit)) {
      const near = r < sw / h ? byShort(r, sw * (r < 1 ? 1 : 1 / r)) : byShort(r, h * (r < 1 ? r : 1));
      size = byShort(r, limit(short, Math.min(near.w, near.h), f.enlarge));
      const zoom = Math.min(size.w / sw, size.h / h);
      inner = { w: Math.min(size.w, even(sw * zoom)), h: Math.min(size.h, even(h * zoom)) };
    } else if (r) {
      const cw = Math.min(w, (h * r) / sar),
        ch = Math.min(h, (w * sar) / r),
        natural = Math.min(cw * sar, ch),
        s = limit(short, natural, f.enlarge);
      view = { x: (w - cw) * f.aspectX, y: (h - ch) * f.aspectX, w: cw, h: ch };
      size = Math.abs(sar - 1) < 1e-6 && s === natural ? { w: down(cw), h: down(ch) } : byShort(r, s);
    } else if (short && (f.enlarge ? short !== Math.min(sw, h) : short < Math.min(sw, h)))
      size = byShort(sw / h, short);
    else size = halved ? { w: down(w), h: down(h) } : { w, h };
    const { pad } = f;
    return {
      full,
      cut,
      side,
      view,
      inner,
      size,
      pad,
      out: { w: size.w + pad.left + pad.right, h: size.h + pad.top + pad.bottom },
    };
  };
  S.outSize = (spec, src, crop) => S.shapeOf(spec, src, crop).out;

  /** จำนวนเฟรมที่คาด คืนฟิล์มเหลือสี่ในห้า แก้สลับเส้นแบบสองเท่าได้สองเท่า */
  S.outFrames = (job, src) => {
    const { scan, double, fps } = S.filtersOf(job.spec),
      rate = scan.startsWith("ivtc") ? 0.8 : scan === "deint" && double ? 2 : 1,
      [a, b = 1] = fps.value.split("/").map(Number),
      seconds = job.cut ? job.cut[1] - job.cut[0] : src.duration;
    if (fps.mode && fps.mode !== "cap" && a > 0) return Math.round((seconds * a) / b);
    return Math.round(seconds * src.video.fps * rate);
  };

  /** ตัวกรองที่ทำให้ภาพไม่เหมือนต้นฉบับ ใช้เตือนคู่กับ lossless */
  const changes = (job) =>
    !!job.crop || !!job.burn || JSON.stringify(S.filtersOf(job.spec)) !== JSON.stringify(S.filtersOff);
  S.pictureProblems = (job, src) => {
    const found = [],
      add = (field, block, text) => found.push({ field, block, text }),
      f = S.filtersOf(job.spec),
      { cut } = S.shapeOf(job.spec, src, job.crop),
      // ตัดก่อนแปลงสี จึงดูสีของต้นฉบับ ไม่ใช่ของไฟล์ใหม่ (problems_filters.rs check_crop)
      { chroma } = src.video,
      SIDE = { top: "บน", bottom: "ล่าง", left: "ซ้าย", right: "ขวา" },
      gone = (path) => /หาย/.test(path);
    const odd = Object.keys(SIDE).find(
      (side) => job.crop?.[side] % 2 && (chroma === "420" || (chroma === "422" && ["left", "right"].includes(side))),
    );
    if (cut.w < 16 || cut.h < 16) add("crop", true, `ตัดขอบจนเหลือภาพ ${cut.w} × ${cut.h} เล็กเกินกว่าจะเข้ารหัส`);
    else if (odd)
      add("crop", true, `ภาพสีแบบ ${[...chroma].join(":")} ตัดได้ทีละสองจุด ขอบ${SIDE[odd]} ${job.crop[odd]} ต้องเป็นเลขคู่`);
    if (job.crop && src.video.dv) add("crop", false, "ตัดขอบแล้วข้อมูล Dolby Vision ไม่ตรงกับภาพอีกต่อไป ไฟล์ใหม่จะเหลือ HDR10");
    if (f.lut && gone(f.lut)) add("picture.filters.lut", true, `หาไฟล์ LUT ไม่เจอ ${f.lut}`);
    if (f.logo && gone(f.logo.path)) add("picture.filters.logo", true, `หาไฟล์โลโก้ไม่เจอ ${f.logo.path}`);
    if (job.burn?.kind === "file" && gone(job.burn.path)) add("burn", true, `หาไฟล์ซับไม่เจอ ${job.burn.path}`);
    if (job.burn) add("burn", false, "ซับที่ฝังลงภาพแล้วปิดหรือเอาออกไม่ได้");
    if (job.spec.video.rate.mode === "lossless" && changes(job))
      add("picture.filters", false, "เลือกแบบไม่เสียคุณภาพ แต่เปิดตัวกรองที่เปลี่ยนภาพ ไฟล์ใหม่จะไม่เหมือนต้นฉบับทุกจุด");
    return found;
  };
}
