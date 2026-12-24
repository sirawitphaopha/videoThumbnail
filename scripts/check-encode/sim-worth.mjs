// หาเรื่องที่คุ้มของ Rust จำลอง venc_worth กับหนังของสองคลัง (แผน encode ชั้น 4.3 · รูปคำตอบอยู่ต้นไฟล์ 4.3-ตัวตรวจ.md)
// รันในหน้าเว็บหลัง simAim ห้ามอ้างของข้างนอก · ชื่อเรื่องแต่งเองทั้งหมด ปกวาดเอง ภาพที่ถ่ายขึ้นที่เก็บสาธารณะได้
// สั่งจากหน้าเว็บทาง window.__enc
//   worthFilms(adult) หนังทุกเรื่องของคลัง ช่องเดียวกับ Movie · worthAnswer(adult) คำตอบที่ถูก · worthLibrary = { normal: [...], adult: [...] } วางคลังเอง
//   worthMs worthWaits = [800, 20] หน่วงทีละครั้ง · worthHold = true ค้าง · worthFail = "เหตุผล" · addFail = { kind, title, detail } ใส่คิวไม่ได้
export function simWorthFilms(S) {
  const NAMES = [
      "ดาวตกเหนือหลังคาบ้านเก่า",
      "The Lighthouse Keeper's Daughter",
      "雨の図書館",
      "คืนที่ทะเลเงียบ",
      "Paper Trains",
      "夜明けのパン屋",
      "ร้านซ่อมนาฬิกาตรงหัวมุมถนนสายสาม ฉบับผู้กำกับตัดต่อใหม่ทั้งเรื่อง The Extended Restoration Cut 2160p UHD BluRay REMUX HDR10 Dolby Vision TrueHD 7.1 Atmos",
      "Seven Quiet Winters",
    ],
    SIZES = [
      [1920, 1080, 14_000],
      [1920, 800, 11_000],
      [1280, 720, 6_500],
      [3840, 2160, 62_000],
      [720, 480, 5_800],
    ],
    SOUND = [
      { lang: "ญี่ปุ่น", codec: "FLAC", layout: "5.1 ch" },
      { lang: "ไทย", codec: "AAC", layout: "2.0 ch" },
      { lang: "อังกฤษ", codec: "DTS-HD MA", layout: "7.1 ch" },
    ],
    /** เลขเดิมทุกครั้งของลำดับนี้ 0 ถึง 1 */
    luck = (i, salt) => ((i * 7919 + salt * 104_729) % 9973) / 9973;
  /** หนังหนึ่งเรื่อง kbps คือบิตเรตของภาพ */
  function film(i, adult, more = {}) {
    const { codec = i % 9 ? "H.264" : "MPEG-2", rich = 1, ...own } = more,
      [w, h, kbps] = SIZES[Math.floor(luck(i, 1) * SIZES.length)],
      duration = Math.round(1300 + luck(i, 2) * 7400),
      audio = SOUND.slice(0, 1 + Math.floor(luck(i, 3) * 3)),
      name = adult ? `ผู้ใหญ่ เรื่องที่ ${i + 1}` : `${NAMES[i % NAMES.length]} ${i + 1}`,
      bits = kbps * (0.75 + luck(i, 4) * 1.6) * rich + audio.reduce((n, a) => n + S.soundKbps(a), 0);
    return {
      id: `${adult ? "a" : "m"}-${i}`,
      path: `${adult ? "E:\\ผู้ใหญ่" : "D:\\หนัง"}\\${name}.mkv`,
      name,
      size: Math.round((bits * 1000 * duration) / 8),
      duration,
      video: `${w} × ${h} ${codec}`,
      audio,
      status: "ok",
      missing: false,
      error: null,
      thumb: i % 3 ? null : S.shelfArt(name, [120, 180], (i * 37) % 360, String(i + 1)),
      ...own,
    };
  }
  /** บิตเรตเสียงที่คาดจากชนิดกับจำนวนช่อง คลังไม่ได้จดไว้ */
  S.soundKbps = ({ codec, layout }) =>
    ({ FLAC: 420, "DTS-HD MA": 520, AAC: 80 })[codec] *
    layout
      .split(" ")[0]
      .split(".")
      .reduce((a, b) => +a + +b, 0);
  /** เหตุที่ข้ามครบทุกแบบ กี่เรื่อง · แบบที่ขึ้นรายการได้ราวเก้าร้อยเรื่องเท่าคลังจริงของพี่กัน */
  const KINDS = (many, adult) => [
    [many, {}],
    [Math.round(many * 0.2), { codec: "H.265" }],
    [Math.round(many * 0.04), { codec: "AV1" }],
    [3, { codec: "VP9" }],
    [Math.round(many * 0.06), { rich: 0.05 }],
    [4, { status: "bad" }],
    [2, { error: "อ่านหัวไฟล์ไม่ได้", video: null, duration: null }],
    [5, { encode: { id: "x1", again: 1, line: "x264 crf 18", adult } }],
    [6, { missing: true }],
    [3, { duration: null }],
    // เสียด้วยเป็น H.265 ด้วย นับเหตุแรกเหตุเดียว
    [2, { codec: "H.265", status: "bad" }],
  ];
  const made = new Map();
  S.worthFilms = (adult) => {
    const own = S.worthLibrary?.[adult ? "adult" : "normal"];
    if (own) return own;
    if (!made.has(adult)) {
      let i = 0;
      const list = KINDS(adult ? 130 : 941, adult).flatMap(([count, more]) =>
        Array.from({ length: count }, () => film(i++, adult, more)),
      );
      // คละลำดับแบบคลังจริง ไม่ใช่เรื่องที่ขึ้นก่อนแล้วตามด้วยเรื่องที่ข้าม
      made.set(
        adult,
        list
          .map((f, n) => [luck(n, 9), f])
          .sort((a, b) => a[0] - b[0])
          .map(([, f]) => f),
      );
    }
    return made.get(adult);
  };
  S.worthFilm = film;
}

export function simWorth(S) {
  const wait = (ms) => new Promise((go) => setTimeout(go, ms)),
    MODERN = ["H.265", "H.266", "AV1", "VP9"],
    /** บิตต่อจุดภาพต่อเฟรมที่ H.265 ใช้ในแต่ละความละเอียด ภาพใหญ่ใช้ต่อจุดน้อยกว่า */
    PER_DOT = [
      [2000, 0.042],
      [1000, 0.062],
      [700, 0.078],
      [0, 0.105],
    ],
    LEAST = 0.1;
  /** ป้ายความละเอียดดูด้านยาว 1920 × 800 ก็เรียก 1080p (media/probe.rs res_label) */
  const label = (w, h) => {
    const [long, short] = w > h ? [w, h] : [h, w];
    return `${
      [
        [3800, 2160],
        [2500, 1440],
        [1900, 1080],
        [1260, 720],
      ].find(([from]) => long >= from)?.[1] ?? short
    }p`;
  };
  const mbps = (kbps) => (kbps >= 9950 ? (kbps / 1000).toFixed(0) : (kbps / 1000).toFixed(1));
  /** เรื่องหนึ่งเป็นแถว หรือเหตุที่ข้าม */
  function look(m, adult) {
    if (m.missing) return "gone";
    if (m.status === "bad" || m.error) return "bad";
    if (m.encode) return "made";
    const [, w, h, codec] = m.video?.match(/^(\d+) × (\d+) (.+)$/) ?? [];
    if (MODERN.includes(codec)) return "modern";
    if (!codec || !m.duration) return "unknown";
    const sound = m.audio.reduce((n, a) => n + S.soundKbps(a), 0),
      kbps = (m.size * 8) / 1000 / m.duration - sound,
      dots = w * h,
      [, bits] = PER_DOT.find(([from]) => Math.sqrt((dots * 9) / 16) >= from),
      middle = (dots * 24 * bits) / 1000,
      sized = (rate) => Math.round(((rate + sound) * 1000 * m.duration) / 8),
      gain = { low: m.size - sized(middle * 1.7), high: m.size - sized(middle * 0.7) };
    if (gain.low < m.size * LEAST) return "small";
    return {
      movie: m.id,
      path: m.path,
      title: m.name,
      adult,
      size: m.size,
      gain,
      why: `${codec} ${label(+w, +h)} ${mbps(kbps)} Mbps`,
      thumb: m.thumb,
    };
  }
  S.worthAnswer = (adult) => {
    const seen = S.worthFilms(adult).map((m) => look(m, adult)),
      rows = seen.filter((x) => typeof x === "object"),
      skipped = ["modern", "small", "bad", "made", "gone", "unknown"]
        .map((why) => ({ why, count: seen.filter((x) => x === why).length }))
        .filter((x) => x.count),
      middle = ({ gain }) => gain.low + gain.high;
    return { rows: rows.toSorted((a, b) => middle(b) - middle(a)), skipped, to: "H.265", real: 0 };
  };
  S.commands.venc_worth = async ({ adult }) => {
    if (typeof adult !== "boolean") throw S.fail("other", "ไม่รู้ว่าเป็นคลังไหน");
    const answer = S.worthAnswer(adult);
    await wait(S.worthWaits.shift() ?? S.worthMs);
    while (S.worthHold) await wait(15);
    if (S.worthFail) throw S.fail("other", "อ่านคลังไม่ได้", [S.worthFail]);
    return answer;
  };
}
