// ไฟล์หนังของ Rust จำลองที่มีเรื่องให้ปรับภาพ ขอบดำ สลับเส้น ฟิล์ม DVD สี 4:4:4 (BUGS ข้อ 1074) · รันในหน้าเว็บหลัง simFiles ห้ามอ้างของข้างนอก
export function simFilesPicture(S) {
  const { DIR, video, audio, tag } = S.sample;
  /** ภาพ 29.97 เฟรมจากทีวี หนึ่งเฟรมมีสองครึ่งคนละจังหวะเวลา */
  const TV = { fps: 29.97, avgFps: 29.97, fieldOrder: "tt" };
  const border = (top, bottom, left, right, more = {}) => ({
    top,
    bottom,
    left,
    right,
    sure: true,
    samples: 12,
    ...more,
  });
  const tvSource = (duration, frames, size) => ({
    size,
    duration,
    video: video({ ...TV, frames, bitrate: Math.round((size * 8) / duration) }),
    audio: [audio(1, "aac", 2, tag("jpn", "", true), { bitrate: 192_000 })],
    subs: [],
    chapters: 0,
    fonts: 0,
    cover: false,
  });

  Object.assign(S.files, {
    // สี่ไฟล์ของชั้น 1.3 ตัวเลขตรงกับไฟล์จริงใน test-media/สร้าง/encode
    edges: { path: `${DIR}\\เทส-ขอบดำ.mkv`, o: { size: 92_975_030 }, look: { crop: border(138, 134, 6, 10) } },
    interlaced: {
      path: `${DIR}\\เทส-สลับเส้น-29.97i.mkv`,
      o: tvSource(24.045, 720, 72_316_172),
      look: { scan: { kind: "interlaced", order: "tff", share: 0.96, text: "ภาพสลับเส้นแบบวิดีโอ ครึ่งบนมาก่อน" } },
    },
    film: {
      path: `${DIR}\\เทส-ฟิล์ม-29.97i.mkv`,
      o: tvSource(60.06, 1800, 87_892_595),
      look: { scan: { kind: "telecine", order: "tff", share: 0.98, text: "ฟิล์ม 23.976 ที่แปลงเป็น 29.97 คืนเป็นฟิล์มได้" } },
    },
    mixed: {
      path: `${DIR}\\เทส-ปนกัน-29.97i.mkv`,
      o: tvSource(36.057, 1080, 86_038_801),
      look: { scan: { kind: "mixed", order: "tff", share: 0.45, text: "ปนกัน บางช่วงเป็นฟิล์ม บางช่วงเป็นวิดีโอ" } },
    },
    /** แต่ละช่วงขอบไม่เท่ากัน ใช้ขอบที่แคบสุด */
    unsure: {
      path: `${DIR}\\เทส-ขอบไม่เท่ากัน.mkv`,
      o: { duration: 7_200, video: video({ fps: 23.976, avgFps: 23.976, frames: 172_627 }) },
      look: { crop: border(20, 20, 0, 0, { sure: false, samples: 24 }), black: { start: 12.5, end: 31.2 } },
    },
    /** จุดภาพไม่เป็นสี่เหลี่ยมจัตุรัส เก็บ 720 × 480 เห็นบนจอเป็น 16:9 */
    dvd: {
      path: `${DIR}\\เทส-DVD.mkv`,
      o: {
        duration: 5_400,
        video: video({ codec: "mpeg2video", width: 720, height: 480, sar: "32:27", ...TV, frames: 161_838 }),
      },
      look: {
        crop: border(0, 0, 8, 8),
        scan: { kind: "telecine", order: "tff", share: 0.99, text: "ฟิล์ม 23.976 ที่แปลงเป็น 29.97 คืนเป็นฟิล์มได้" },
      },
    },
    /** สี 4:4:4 ตัดขอบเลขคี่ได้ */
    full444: {
      path: `${DIR}\\เทส-444.mkv`,
      o: { video: video({ profile: "High 4:4:4 Predictive", pixFmt: "yuv444p", chroma: "444" }) },
      look: { crop: border(21, 21, 0, 0) },
    },
  });
}
