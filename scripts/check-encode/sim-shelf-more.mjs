// รายละเอียดของไฟล์ที่แปลงหนึ่งเรื่อง คำตอบของ venc_shelf_more ใน Rust จำลอง (BUGS ข้อ 1105) · รันในหน้าเว็บก่อน simShelf ห้ามอ้างของข้างนอก
export function simShelfMore(S) {
  const rateOf = (bytes, seconds) => Math.round((bytes * 8) / seconds / 1000);
  const pictureOf = ({ codec, width, height, bits, hdr, fps }) => ({ codec, width, height, bits, hdr, fps });
  /** 2 แทร็ก FLAC 5.1 ch · to คือชนิดใหม่เมื่อแปลงเสียง */
  const soundOf = (list, to) => {
    if (!list.length) return "ไม่มีเสียง";
    const [{ codec, channels }] = list,
      name = `${(to ?? codec).toUpperCase()} ${{ 6: "5.1", 8: "7.1" }[channels] ?? `${channels}.0`} ch`;
    return list.length > 1 ? `${list.length} แทร็ก ${name}` : name;
  };
  /** จดไว้ก่อนชั้น 1.5 แล้วไฟล์ไม่อยู่ รู้แค่ขนาด */
  const UNKNOWN = (size) => ({
    container: "",
    codec: "",
    width: 0,
    height: 0,
    bits: 0,
    hdr: "",
    fps: 0,
    kbps: 0,
    audio: "",
    size,
  });
  /** ใบตรวจเทียบต้นฉบับ แบบเดียวกับ vencode/proof.rs */
  const proofOf = (item, src, converted, short) => {
    const frames = Math.round(item.duration * src.video.fps),
      row = (kind, track, { lang = "", title = "" }, old, now, verdict) => ({
        item: kind,
        track,
        lang,
        title,
        old,
        new: now,
        verdict,
      });
    return [
      row("picture", 0, {}, frames, frames, "whole"),
      ...src.audio.map((a, i) => row("sound", i + 1, a, item.duration, item.duration, converted ? "whole" : "exact")),
      ...src.subs.map((s, i) => {
        const lost = short && i === src.subs.length - 1;
        return row("subs", i + 1, s, 1_284, lost ? 611 : 1_284, lost ? "lost" : "exact");
      }),
      row("chapters", 0, {}, 12, 12, "whole"),
      row("fonts", 0, {}, 7, 0, "left"),
      row("cover", 0, {}, 1, 1, "whole"),
    ];
  };
  S.shelfMoreOf = (item) => {
    const { spec, own, notes, score, old, short } = S.shelfInside.get(item.id),
      codec = S.table.codecs.find((c) => c.id === spec.video.encoder),
      box = S.table.containers.find((c) => c.id === spec.container),
      src = S.readSource(item.src),
      { w, h } = S.outSize(spec, src),
      sound = spec.audio.mode === "convert" ? spec.audio.spec.codec : null,
      { rate, params } = spec.video,
      list = Object.entries(params).map(([k, v]) => `${k}=${v}`),
      picture = [
        `-c:v ${codec.lib}`,
        rate.mode === "crf" && `-crf ${rate.crf}`,
        codec.paramsFlag && `${codec.paramsFlag} ${list.join(":")}`,
      ].filter(Boolean);
    return {
      item,
      spec,
      // ของเรื่องนี้เอง แปลงใหม่แล้วต้องส่งกลับเข้าคิวครบ
      tracks: [{ stream: 1, keep: true, audio: null }],
      cut: null,
      crop: { top: 20, bottom: 20, left: 0, right: 0 },
      burn: null,
      zones: [],
      changed: Object.entries(own).map(([name, [from, to]]) => ({ name, from, to })),
      commands: [
        `ffmpeg -hide_banner -i "${item.src}" -map 0:v:0 ${picture.join(" ")} "${item.path}.partial.mkv"`,
        `mkvmerge -o "${item.path}" "${item.path}.partial.mkv" --no-video "${item.src}"`,
      ],
      encoder: `${codec.label} 4.1+1`,
      // รายการเก่าแปลงก่อนมีการจดแรม
      ram: old ? 0 : 1_321_205_760,
      started: item.at - item.took * 1000,
      finished: item.at,
      before: old
        ? UNKNOWN(item.srcSize)
        : {
            container: "MKV",
            ...pictureOf(src.video),
            kbps: rateOf(item.srcSize, item.duration),
            audio: soundOf(src.audio),
            size: item.srcSize,
          },
      after: old
        ? UNKNOWN(item.size)
        : {
            container: box.label,
            ...pictureOf(src.video),
            codec: codec.codec,
            width: w,
            height: h,
            bits: spec.video.bits || src.video.bits,
            hdr: spec.video.hdr === "sdr" ? "" : src.video.hdr,
            kbps: rateOf(item.size, item.duration),
            audio: soundOf(src.audio, sound),
            size: item.size,
          },
      notes,
      score,
      proof: old ? [] : proofOf(item, src, sound, short),
    };
  };
}
