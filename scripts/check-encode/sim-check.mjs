// ตัวไล่ค่าที่ขัดกันของ Rust จำลอง แทน venc_check กับการคาดขนาด (BUGS ข้อ 1069) · ข้อความตรงกับ vencode/problems.rs problems_tracks.rs
// ทำเฉพาะข้อที่หน้าจอเจอได้จากการกดบนหน้า · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
export function simCheck(S) {
  const codecOf = (id) => S.table.codecs.find((c) => c.id === id);
  const boxOf = (id) => S.table.containers.find((c) => c.id === id);
  const LABEL = { hdmv_pgs_subtitle: "PGS", dvd_subtitle: "VobSub", subrip: "SRT" };
  const trackName = (kind, list, t) => {
    const lang = !t.lang || t.lang === "und" ? "" : ` ${t.lang}`;
    return `${kind}ที่ ${list.indexOf(t) + 1}${lang} ชนิด ${LABEL[t.codec] ?? t.codec.toUpperCase()}`;
  };
  const outSeconds = (job, src) => (job.cut ? Math.min(job.cut[1], src.duration) - job.cut[0] : src.duration);

  /** แทร็กที่จะอยู่ในไฟล์ใหม่ กับที่ใส่กล่องไม่ได้ */
  function tracks(job, src, box) {
    const pick = (t) => job.tracks.find((p) => p.stream === t.stream),
      takes = (codec) => box.anyAudio || box.audio.includes(codec),
      out = { audio: [], stuck: [], lostSubs: [], subs: [], wrong: [] };
    if (box.id === "raw") return out;
    for (const a of src.audio) {
      const p = pick(a);
      if (p && !p.keep) continue;
      const rule = p?.audio ?? job.spec.audio;
      if (rule.mode === "none") continue;
      if (rule.mode === "convert") {
        const codec = rule.spec.codec === "pcm" ? "pcm_s24le" : rule.spec.codec;
        (takes(codec) ? out.audio : out.wrong).push({ src: a, spec: rule.spec });
      } else (takes(a.codec) ? out.audio : out.stuck).push(takes(a.codec) ? { src: a, spec: null } : a);
    }
    for (const s of src.subs) {
      const p = pick(s);
      if (!(p ? p.keep : job.spec.subs)) continue;
      const fits = s.text ? box.textSubs : box.imageSubs.includes(s.codec);
      (fits ? out.subs : out.lostSubs).push(s);
    }
    return out;
  }

  function audioBytes(t, seconds) {
    const bits = t.audio.reduce((sum, a) => {
      if (!a.spec) return sum + (a.src.bitrate ?? 192_000);
      return sum + (Number(a.spec.p?.bitrate) || 96 * a.src.channels) * 1000;
    }, 0);
    return (bits * seconds) / 8;
  }

  S.problems = (job, src) => {
    const found = [],
      add = (field, block, text) => found.push({ field, block, text }),
      { video: v, picture } = job.spec,
      codec = codecOf(v.encoder),
      box = boxOf(job.spec.container),
      rate = v.rate;
    if (!codec || !box) return [{ field: "video.encoder", block: true, text: `ไม่รู้จักตัวเข้ารหัส ${v.encoder}` }];
    if (box.id === "raw" ? !codec.rawExt : !codec.containers.includes(box.id)) {
      const can = codec.containers.map((id) => boxOf(id).label).join(" ");
      add(
        "container",
        true,
        box.id === "raw"
          ? `${codec.format} ${codec.rawWhy}`
          : `ภาพ ${codec.format} ใส่ใน ${box.label} ไม่ได้ เลือกได้ ${can}`,
      );
    }
    if (!codec.rates.includes(rate.mode)) add("video.rate.mode", true, `${codec.label} คุมคุณภาพแบบนี้ไม่ได้`);
    if (rate.mode === "crf" && (rate.crf < codec.crf.min || rate.crf > codec.crf.max))
      add("video.rate.crf", true, `ค่าคุณภาพของ ${codec.label} ต้องอยู่ระหว่าง ${codec.crf.min} ถึง ${codec.crf.max}`);
    if (rate.mode === "bitrate" && !rate.kbps) add("video.rate.kbps", true, "ยังไม่ได้ใส่บิตเรต");
    if (rate.mode === "size" && !(rate.sizeMb > 0)) add("video.rate.sizeMb", true, "ยังไม่ได้ใส่ขนาดไฟล์");
    const bits =
      rate.mode === "lossless" ? src.video.bits : v.bits || (codec.bits.includes(src.video.bits) ? src.video.bits : 8);
    if (src.video.hdr && v.hdr === "keep" && bits < 10)
      add("video.hdr", true, `ต้นฉบับเป็น HDR แต่ไฟล์ใหม่เป็น ${bits} บิต สีจะซีด เลือกแปลงเป็นภาพธรรมดา หรือใช้ 10 บิต`);
    else if (bits < src.video.bits)
      add("video.bits", false, `ต้นฉบับ ${src.video.bits} บิต ไฟล์ใหม่ ${bits} บิต การไล่สีจะหยาบลง`);

    const size = S.outSize(job.spec, src);
    if (picture.short > Math.min(size.w, size.h) && picture.aspect)
      add("picture.short", false, `ภาพที่ตัดแล้วเล็กกว่า ${picture.short} โปรแกรมไม่ขยายภาพ จะได้ ${size.w} × ${size.h}`);

    const t = tracks(job, src, box);
    for (const a of t.stuck)
      add("audio", true, `${trackName("เสียง", src.audio, a)} ใส่ใน ${box.label} ไม่ได้ ต้องแปลงเสียง เอาออก หรือเลือก MKV`);
    for (const a of t.wrong) add("audio", true, `เสียง ${a.spec.codec.toUpperCase()} ใส่ใน ${box.label} ไม่ได้`);
    for (const s of t.lostSubs)
      add("subs", false, `${trackName("ซับ", src.subs, s)} ใส่ใน ${box.label} ไม่ได้ ไฟล์ใหม่จะไม่มีซับนี้`);
    if (box.textSubs && box.textSubs !== "copy" && t.subs.some((s) => ["ass", "ssa"].includes(s.codec)))
      add("subs", false, `ซับ ASS ใน ${box.label} เหลือแค่ตัวหนังสือ สี ฟอนต์ และตำแหน่งหายไป`);
    if (src.audio.length && !t.audio.length && !t.stuck.length && !t.wrong.length && box.id !== "raw")
      add("audio", false, "ไฟล์ใหม่จะไม่มีเสียง");
    if (job.spec.fonts && src.fonts && !box.fonts && box.id !== "raw")
      add("fonts", false, `${box.label} เก็บไฟล์แนบไม่ได้ ฟอนต์ไม่ไปด้วย`);
    if (rate.mode === "size" && rate.sizeMb > 0) {
      const seconds = outSeconds(job, src),
        kbps = Math.floor((rate.sizeMb * 8e6 * 0.985) / seconds / 1000 - (audioBytes(t, 1) * 8) / 1000);
      if (kbps < 24)
        add("video.rate.sizeMb", true, `${rate.sizeMb} MB เล็กเกินไปสำหรับความยาว ${Math.round(seconds)} วินาที`);
      else if ((kbps * 1000) / (src.video.width * src.video.height * src.video.fps) < 0.012)
        add("video.rate.sizeMb", false, `เหลือให้ภาพแค่ ${kbps} kbps ภาพจะแตก ควรย่อขนาดภาพ ตัดให้สั้นลง หรือเพิ่มขนาดไฟล์`);
    }
    return found.sort((a, b) => Number(b.block) - Number(a.block));
  };

  /** ขนาดภาพของไฟล์ใหม่ สูตรเดียวกับ plan() ใน vencode/filters.rs เฉพาะจุดภาพสี่เหลี่ยมจัตุรัส · ตัดแล้วไม่ขยาย จึงปัดลงเป็นเลขคู่ */
  S.outSize = (spec, src) => {
    const even = (n) => Math.max(2, Math.round(n / 2) * 2),
      down = (n) => Math.max(2, Math.floor(n / 2) * 2),
      { width: w, height: h } = src.video,
      { short, aspect } = spec.picture,
      byShort = (r, s) => (r < 1 ? { w: even(s), h: even(s / r) } : { w: even(s * r), h: even(s) });
    if (!aspect) return short && short < Math.min(w, h) ? byShort(w / h, short) : { w: down(w), h: down(h) };
    const [a, b] = aspect.split(":").map(Number),
      r = a / b,
      cut = { w: Math.min(w, h * r), h: Math.min(h, w / r) },
      natural = Math.min(cut.w, cut.h);
    return !short || short >= natural ? { w: down(cut.w), h: down(cut.h) } : byShort(r, short);
  };

  /** ขนาดที่คาด เลข crf มากไฟล์เล็กลง หกขั้นราวครึ่งหนึ่ง · ตัวเลขแค่ต้องสมเหตุผลและเปลี่ยนตามค่า */
  S.guess = (job, src) => {
    const { rate } = job.spec.video,
      codec = codecOf(job.spec.video.encoder),
      seconds = outSeconds(job, src),
      t = tracks(job, src, boxOf(job.spec.container)),
      { w, h } = S.outSize(job.spec, src),
      step =
        ((codec.crf.higherIsBetter ? -1 : 1) * (rate.crf - codec.crf.default) * 51) / (codec.crf.max - codec.crf.min),
      crfBits = w * h * src.video.fps * 0.07 * 2 ** (-step / 6),
      videoBits = {
        crf: crfBits,
        bitrate: rate.kbps * 1000,
        size: (rate.sizeMb * 8e6) / seconds,
        fixed: w * h * src.video.fps * 2.4,
        lossless: w * h * src.video.fps * 4,
      }[rate.mode],
      whole = rate.mode === "size" ? 0 : audioBytes(t, seconds),
      bytes = Math.round((videoBits * seconds) / 8 + whole);
    return {
      bytes,
      low: Math.round(bytes * 0.85),
      high: Math.round(bytes * 1.18),
      fps: 62.5,
      seconds: (seconds * src.video.fps) / 62.5,
    };
  };
}
