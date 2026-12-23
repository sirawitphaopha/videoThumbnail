// รายการไฟล์ที่แปลงของ Rust จำลอง ครบทุกแบบที่หน้าชั้นไฟล์ที่แปลงต้องรับได้ (BUGS ข้อ 1105 · ข้อตกลง 1.5) · รันในหน้าเว็บก่อน simShelf ห้ามอ้างของข้างนอก
// ปกทุกใบวาดเอง ชื่อเรื่องกับรหัสแต่งเอง ภาพที่ถ่ายขึ้นที่เก็บสาธารณะได้ · ปกมีกรอบสีชมพูชิดขอบสี่ด้าน ถูกตัดหรือบีบแล้วเห็นทันที
export function simShelfItems(S) {
  const MB = 1e6,
    GB = 1e9,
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
   * own ค่าที่แก้จากชุด { ช่อง: [เดิม, ใหม่] } ชื่อช่องแบบหน้าตั้งค่าละเอียด · old จดไว้ก่อนชั้น 1.5 ไม่รู้ข้อมูลภาพก่อนกับหลัง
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
    S.shelfInside.set(item.id, { spec, own, notes, score, old });
    return item;
  };
  S.shelfInside = new Map();

  const LONG =
    "[Medikammer] とても長いタイトルの映画 〜永遠に続く物語の果てに〜 ภาพยนตร์ที่ชื่อยาวที่สุดในคลังหนังของบ้านนี้ The Extremely Long Movie Title That Never Ends Director's Cut (2024)";
  /** แบบที่ต้องมีทั้งสองหน้า ชื่อเรื่องต่างกันจึงรู้ทันทีว่าปนกันไหม */
  const both = (adult, name) => [
    // ปกตั้ง ไฟล์อยู่ครบ แก้ค่าจากชุดสามอย่าง มีคะแนน
    {
      key: "tall",
      title: name("ดาวเหนือ (2023)", "ABT-101 ห้องสีฟ้า"),
      cover: "tall",
      movie: adult ? "a-tall" : "m0",
      own: { "rate.crf": ["20", "18"], bits: ["10", "8"], "aq-mode": ["3", "2"], tune: ["", "animation"] },
      score: { kind: "vmaf", value: 95.4 },
      srcSize: 8.4 * GB,
      size: 3.1 * GB,
    },
    {
      key: "wide",
      title: name("Harbor Lights (2021)", "ABT-102 ระเบียงบ่าย"),
      cover: "wide",
      srcSize: 7.1 * GB,
      size: 2.6 * GB,
    },
    { key: "nocover", title: name("Paper Kites (2012)", "ABT-103 ไม่มีปก"), srcSize: 5.2 * GB, size: 1.9 * GB },
    // ไฟล์ถูกลบหรือย้าย ไดรฟ์ยังอยู่
    {
      key: "lost",
      title: name("Iron Tide (2024)", "ABT-104 ฝนกลางคืน"),
      cover: "tall",
      away: "gone",
      srcSize: 9.9 * GB,
      size: 4 * GB,
    },
    {
      key: "away",
      title: name("Silent Orbit (2018)", "ABT-105 ไดรฟ์นอก"),
      cover: "tall",
      away: "drive",
      srcSize: 6.6 * GB,
      size: 2.2 * GB,
    },
    // ไดรฟ์กำลังตื่น ยังไม่รู้ว่าไฟล์อยู่ไหม ได้คำตอบหลัง S.wakeMs
    {
      key: "slow",
      title: name("The Long Tide (2011)", "ABT-113 ไดรฟ์หลับ"),
      cover: "tall",
      away: "slow",
      srcSize: 5.8 * GB,
      size: 2.4 * GB,
    },
    // ต้นทางถูกลบ ปกยังอยู่เพราะเก็บปกเต็มไว้
    {
      key: "gone",
      title: name("เมืองในหมอก (2015)", "ABT-106 ต้นทางหาย"),
      cover: "tall",
      srcAway: "gone",
      movie: null,
      movieHere: false,
      trashed: true,
      srcSize: 4.4 * GB,
      size: 1.7 * GB,
    },
    // เรื่องเดียวกับ tall แปลงครั้งที่สอง
    {
      key: "again",
      title: name("ดาวเหนือ (2023)", "ABT-101 ห้องสีฟ้า"),
      path: `${HOME}\\${name("ดาวเหนือ (2023)", "ABT-101 ห้องสีฟ้า")} (2).mkv`,
      cover: "tall",
      movie: adult ? "a-tall" : "m0",
      preset: "matroska-av1-hq",
      times: 2,
      srcSize: 8.4 * GB,
      size: 2.3 * GB,
    },
    {
      key: "bigger",
      title: name("Glass Harbor (2016)", "ABT-107 ใหญ่ขึ้น"),
      cover: "tall",
      preset: "matroska-h265-super-hq",
      srcSize: 1.2 * GB,
      size: 1.5 * GB,
      notes: ["ไฟล์ใหม่ใหญ่กว่าต้นฉบับ 25%"],
    },
    {
      key: "hurt",
      title: name("Copper Sky (2014)", "ABT-108 เสียช่วงสั้น"),
      cover: "wide",
      damaged: true,
      srcSize: 3.9 * GB,
      size: 1.4 * GB,
      notes: ["ต้นฉบับมีจุดเสีย 3 จุด ภาพตรงนั้นอาจแตก", "ต้นฉบับจดไว้ว่ามี 1,440 เฟรม ถอดได้ 1,427 เฟรม"],
    },
    {
      key: "shelved",
      title: name("Night Bus (2020)", "ABT-109 บนชั้น"),
      cover: "tall",
      onShelf: true,
      srcSize: 7.7 * GB,
      size: 2.9 * GB,
    },
    {
      key: "long",
      title: name(LONG, LONG.replace("[Medikammer]", "ABT-110")),
      cover: "tall",
      srcSize: 78.4 * GB,
      size: 21.3 * GB,
    },
    // ลดไม่ถึงหนึ่งเปอร์เซ็นต์ กับไฟล์เล็กที่หน่วยเป็น MB
    {
      key: "same",
      title: name("Ember (2022)", "ABT-111 เกือบเท่าเดิม"),
      cover: "tall",
      srcSize: 2_000 * MB,
      size: 1_994 * MB,
    },
    {
      key: "small",
      title: name("ลมหนาว (2020)", "ABT-112 ไฟล์เล็ก"),
      cover: "tall",
      preset: "web-social-25-mb",
      srcSize: 221.5 * MB,
      size: 24.6 * MB,
    },
    // จดไว้ก่อนชั้น 1.5 แล้วไฟล์หายทั้งคู่ ไม่รู้ข้อมูลภาพ ไม่รู้ว่าชุดเดิมคืออะไร
    {
      key: "old",
      title: name("สายลมเดือนเมษา (2017)", "ABT-114 รายการเก่า"),
      away: "gone",
      srcAway: "drive",
      movieHere: false,
      old: true,
      srcSize: 3.3 * GB,
      size: 1.6 * GB,
    },
  ];
  /** ครบทุกแบบทั้งสองหน้า หน้าละสิบห้าเรื่อง */
  S.shelfKinds = () =>
    [false, true].flatMap((adult) =>
      both(adult, (normal, mine) => (adult ? mine : normal)).map((x) => ({
        ...x,
        adult,
        key: `${adult ? "a" : "n"}-${x.key}`,
      })),
    );
  /** รายการเยอะไว้ลองเลื่อน · ปกคนละภาพทุกเรื่อง เลขเรื่องอยู่ในชื่อ */
  S.shelfMany = (count, adult = false) =>
    Array.from({ length: count }, (_, i) => ({
      key: `${adult ? "a" : "n"}-many-${i}`,
      title: `${adult ? "ABM" : "เรื่องที่"} ${String(i + 1).padStart(4, "0")}`,
      mark: `ภาพที่ ${i + 1}`,
      adult,
      cover: i % 7 === 3 ? "wide" : i % 11 === 5 ? null : "tall",
      days: i / 8,
      srcSize: (2 + (i % 9)) * GB,
      size: (0.7 + (i % 5) * 0.4) * GB,
      onShelf: i % 6 === 0,
      away: i % 13 === 7 ? "gone" : "",
    }));
}
