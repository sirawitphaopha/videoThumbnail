// รายการไฟล์ที่แปลงของ Rust จำลอง จากของที่บอกมาแค่ที่ต่างจากปกติ (BUGS ข้อ 1105 · ข้อตกลง 1.5) · รันในหน้าเว็บก่อน simShelf ห้ามอ้างของข้างนอก
// ปกทุกใบวาดเอง ชื่อเรื่องกับรหัสแต่งเอง ภาพที่ถ่ายขึ้นที่เก็บสาธารณะได้ · ปกมีกรอบสีชมพูชิดขอบสี่ด้าน ถูกตัดหรือบีบแล้วเห็นทันที
export function simShelfItems(S) {
  const GB = 1e9,
    DAY = 86_400_000,
    /** เวลาตายตัว ภาพที่ถ่ายคนละรอบจึงเหมือนกัน */
    NOW = Date.parse("2026-12-23T20:00:00+07:00"),
    HOME = "D:\\Medikammer Encode",
    /** ไดรฟ์ที่ไม่ได้ต่ออยู่หรือยังไม่ตอบ ไม่มีใน S.drives */
    AWAY = "G:\\ไฟล์ที่แปลง",
    SHELF = { normal: "D:\\หนัง", adult: "D:\\ผู้ใหญ่" };
  /** กว้างกับสูงของปกแต่ละแบบ ตรงกับช่องใน src/lib/coverRatio.ts */
  const ART = { normal: { tall: [600, 900], wide: [1280, 720] }, adult: { tall: [564, 800], wide: [800, 538] } };

  const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  /** ปกวาดเองหนึ่งใบ · mark ต่างกันได้ภาพต่างกัน พันเรื่องจึงเป็นพันภาพ */
  S.shelfArt = (title, [w, h], hue, mark = "") => {
    const size = Math.round(Math.min(w, h) / 11);
    return `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x2=".3" y2="1"><stop stop-color="hsl(${hue},45%,22%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360},55%,58%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.68}" cy="${h * 0.34}" r="${Math.min(w, h) * 0.17}" fill="hsl(${(hue + 180) % 360},60%,68%)" opacity=".75"/><text x="${size * 0.7}" y="${h - size * 1.7}" font-family="Tahoma,sans-serif" font-size="${size}" font-weight="700" fill="#fff">${escape(title.slice(0, 14))}</text><text x="${size * 0.7}" y="${h - size * 0.7}" font-family="Tahoma,sans-serif" font-size="${size * 0.55}" fill="#fff">${escape(mark || "ภาพวาดสำหรับเทส")}</text><rect x="3" y="3" width="${w - 6}" height="${h - 6}" fill="none" stroke="#ff2d95" stroke-width="6"/></svg>`,
    )}`;
  };

  /** บรรทัดย่อใต้ปก x265 crf 20 preset slow 10 บิต · เรียงแบบเดียวกับ vencode/shelf/line.rs */
  const lineOf = ({ video: { encoder, rate, params, bits } }) => {
    const { label, speedParam } = S.table.codecs.find((c) => c.id === encoder),
      size = {
        crf: `crf ${rate.crf}`,
        bitrate: `${rate.kbps} kbps`,
        size: `ไม่เกิน ${rate.sizeMb} MB`,
        lossless: "Lossless",
      }[rate.mode],
      named = [speedParam, "tune"].filter((name) => params[name]).map((name) => `${name} ${params[name]}`);
    return [label, size, ...named, bits && `${bits} บิต`].filter(Boolean).join(" ");
  };

  let serial = 0;
  /**
   * หนึ่งรายการจากของที่บอกมาแค่ที่ต่างจากปกติ
   * cover tall wide หรือไม่ใส่ · away กับ srcAway หาไฟล์ไม่ได้เพราะอะไร gone หาย drive ไดรฟ์ไม่ได้ต่อ slow ไดรฟ์ยังไม่ตอบ
   * own ค่าที่แก้จากชุด { ช่อง: [เดิม, ใหม่] } ชื่อช่องแบบหน้าตั้งค่าละเอียด · old จดไว้ก่อนชั้น 1.5 ไม่รู้ข้อมูลภาพก่อนกับหลัง · short ซับแทร็กสุดท้ายหายไป
   */
  S.shelfItem = (seed) => {
    const {
        key = `x${serial}`,
        title,
        adult = false,
        preset = "matroska-h265-hq",
        srcSize = 6 * GB,
        size = 2 * GB,
        cover = null,
        away = "",
        srcAway = "",
        days = serial,
        own = {},
        notes = [],
        score = null,
        old = false,
        short = false,
        mark = "",
        ...rest
      } = seed,
      side = adult ? "adult" : "normal",
      chosen = S.presets.find((p) => p.id === preset),
      spec = S.fullSpec(chosen.spec),
      art = cover && ART[side][cover];
    for (const [name, [, to]] of Object.entries(own)) {
      if (name === "rate.crf") spec.video.rate.crf = Number(to);
      else if (name === "bits") spec.video.bits = Number(to);
      else spec.video.params[name] = to;
    }
    serial++;
    const item = {
      id: `enc-${key}`,
      at: NOW - days * DAY - serial * 60_000,
      title,
      adult,
      src: `${SHELF[side]}\\${title}.mkv`,
      srcSize,
      srcHere: !srcAway,
      srcAway,
      movie: `m-${key}`,
      movieHere: true,
      path: `${["drive", "slow"].includes(away) ? AWAY : HOME}\\${title}.${S.table.containers.find((c) => c.id === spec.container).ext}`,
      size,
      here: !away,
      away,
      cover: art ? S.shelfArt(title, art, (serial * 47) % 360, mark) : null,
      coverAspect: art ? art[0] / art[1] : null,
      times: 1,
      onShelf: false,
      preset: Object.keys(own).length ? "" : preset,
      presetName: Object.keys(own).length ? `แก้จาก ${chosen.group} ${chosen.name}` : chosen.name,
      line: lineOf(spec),
      duration: 6_420,
      took: 5_071.4,
      fps: 30.4,
      damaged: false,
      cut: false,
      trashed: false,
      ...rest,
    };
    // ช่องที่อ่านเฉพาะตอนเปิดแผง ไม่ไปกับรายการ
    S.shelfInside.set(item.id, { spec, own, notes, score, old, short });
    return item;
  };
  S.shelfInside = new Map();
}
