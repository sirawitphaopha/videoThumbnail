// Dolby Vision กับ HDR10+ ของ Rust จำลอง venc_dynamic venc_light ไฟล์เทสสี่แบบ และข้อความ MediaInfo ของไฟล์พวกนั้น (แผน encode ชั้น 5.2 · BUGS ข้อ 1169)
// รันในหน้าเว็บหลัง simFilesPicture ห้ามอ้างของข้างนอก · กฎเดียวกับ vencode/dynamic/plan.rs เฉพาะข้อที่กดเจอบนหน้าจอ
// ไฟล์ files.disc แผ่นโปรไฟล์ 7 FEL กับ HDR10+ · dolby8 โปรไฟล์ 8.1 · dolby5 โปรไฟล์ 5 · plus มี HDR10+ อย่างเดียว
// สั่งจากหน้าเว็บทาง window.__enc
//   dynAsks งานที่ถามมาทั้งหมด · dynFail = "เหตุผล" ถามไม่สำเร็จ · dynMs หน่วงคำตอบ
//   noStamp = true เช็กเวลาแก้ไฟล์ไม่ได้
//   light ผลของ venc_light · lightHold = 40 ค้างไว้ที่ 40% · lightFail = "เหตุผล" · lightReads อ่านไปกี่ครั้ง
export const DYNAMIC_DEFAULTS = {
  noStamp: false,
  dynFail: null,
  dynMs: 5,
  light: null,
  lightHold: null,
  lightFail: null,
  lightMs: 60,
};

export function simDynamic(S) {
  const { DIR, video, audio, tag } = S.sample,
    UHD = {
      codec: "hevc",
      profile: "Main 10",
      width: 3840,
      height: 2160,
      fps: 23.976,
      avgFps: 23.976,
      bits: 10,
      pixFmt: "yuv420p10le",
      primaries: "bt2020",
      transfer: "smpte2084",
      matrix: "bt2020nc",
      maxCll: "1000,400",
      el: "",
      plus: false,
    },
    film = (name, size, v) => ({
      path: `${DIR}\\${name}.mkv`,
      o: {
        size,
        duration: 7200,
        video: video({ ...UHD, frames: 172_627, bitrate: Math.round((size * 8) / 7200), ...v }),
        audio: [audio(1, "truehd", 8, tag("eng", "", true), { bitrate: 4_200_000 })],
      },
    });
  Object.assign(S.files, {
    disc: film("แผ่น UHD โปรไฟล์ 7", 61.2e9, { hdr: "dv", dv: "7.6", el: "fel", plus: true }),
    dolby8: film("สตรีม โปรไฟล์ 8.1", 14.1e9, { hdr: "dv", dv: "8.1" }),
    dolby5: film("สตรีม โปรไฟล์ 5", 12.7e9, { hdr: "dv", dv: "5.0", transfer: "", primaries: "", matrix: "" }),
    plus: film("แผ่น HDR10+", 48.4e9, { hdr: "hdr10plus", plus: true }),
  });
  S.dynAsks = [];
  S.lightReads = 0;

  const TRIED = ["x265", "svt-av1", "aom", "rav1e", "hevc_nvenc", "av1_nvenc"];
  /** เหตุที่ใช้กับทั้งสองแบบ */
  const refused = ({ spec }) => {
    const codec = S.table.codecs.find((c) => c.id === spec.video.encoder),
      f = S.filtersOf(spec);
    if (spec.video.hdr === "sdr") return "แปลงเป็นภาพธรรมดาแล้วไม่ต้องใช้ข้อมูลนี้";
    if (spec.video.hdr === "hdr10") return "เลือกให้เหลือ HDR10 ไว้";
    if (!["hevc", "av1"].includes(codec.codec)) return `${codec.label} ไม่มีที่เก็บข้อมูลนี้ ใช้ H.265 หรือ AV1`;
    if (!TRIED.includes(codec.id)) return `ยังไม่ได้ลองกับ ${codec.label}`;
    if (f.rotate || f.flip || spec.picture.aspect) return "หมุนหรือเปลี่ยนสัดส่วนภาพแล้ว ตำแหน่งที่จดไว้ไม่ตรงกับภาพ";
    return "";
  };
  S.dynamicRows = (job) => {
    const v = S.readSource(job.src).video,
      box = S.table.containers.find((c) => c.id === job.spec.container),
      copy = job.spec.video.encoder === "copy",
      why = copy ? "" : refused(job),
      rows = [];
    if (v.dv) {
      const disc = v.dv.startsWith("7."),
        name = `Dolby Vision ${disc ? `7 ${v.el.toUpperCase()}`.trim() : v.dv.replace(/^5\.0$/, "5")}`,
        no =
          why ||
          (copy || ["mkv", "mp4", "mov"].includes(box.id) ? "" : `${box.label} ไม่มีที่จด Dolby Vision ใช้ MKV หรือ MP4`);
      rows.push(
        no
          ? { kind: "dv", name, fate: "drop", why: no }
          : disc && !copy
            ? { kind: "dv", name, fate: "convert81", why: "แปลงเป็นโปรไฟล์ 8.1 ชั้นเสริม FEL ที่เติมรายละเอียดเป็น 12 บิตถูกตัดออก" }
            : {
                kind: "dv",
                name,
                fate: "keep",
                why: v.dv === "5.0" && !copy ? "เปิดบนจอที่ไม่มี Dolby Vision สีเพี้ยน ต้นฉบับก็เป็นแบบนี้" : "",
              },
      );
    }
    if (v.plus) rows.push({ kind: "plus", name: "HDR10+", fate: why ? "drop" : "keep", why });
    return rows;
  };

  // ---------- ความสว่างรายฉาก
  const nits = (n) => Math.round(n * 100) / 100;
  /** หนังสองชั่วโมง ฉากละราวแปดวินาที ฉากสว่างสุดอยู่ที่หนึ่งในสามของเรื่อง */
  function curve(kind, seconds, scenes, peak) {
    const points = Array.from({ length: scenes }, (_, i) => {
        const dark = 0.5 + 0.5 * Math.sin(i / 9) * Math.sin(i / 2.3),
          max = i === Math.round(scenes / 3) ? peak : 4 + 0.6 * peak * dark ** 3;
        return {
          at: nits((i * seconds) / scenes),
          max: nits(max),
          avg: nits(max / 14),
          min: kind === "dv" ? 0.005 : null,
        };
      }),
      top = points.reduce((a, b) => (b.max > a.max ? b : a));
    return {
      kind,
      scenes,
      points,
      peak: top.max,
      peakAt: top.at,
      average: nits(points.reduce((sum, p) => sum + p.avg, 0) / scenes),
    };
  }
  S.light ??= { seconds: 7200, curves: [curve("dv", 7200, 900, 1023.4), curve("plus", 7200, 640, 650)] };

  const FORMAT = {
      dv: (v) =>
        `Dolby Vision, Version 1.0, Profile ${v.dv}, dvhe.0${v.dv[0]}.06, BL+${v.el ? "EL+" : ""}RPU, HDR10 compatible`,
      plus: () => "SMPTE ST 2094 App 4, Version HDR10+ Profile B, HDR10+ Profile B compatible",
    },
    wait = (ms) => new Promise((go) => setTimeout(go, ms)),
    stops = new Set(),
    { venc_stop } = S.commands;
  Object.assign(S.commands, {
    venc_dynamic: async ({ job }) => {
      S.dynAsks.push(structuredClone(job));
      await wait(S.dynMs);
      if (S.dynFail) throw S.dynFail;
      return S.dynamicRows(job);
    },
    venc_light: async ({ id }) => {
      S.lightReads++;
      const tell = (pct) =>
        window.__emit("venc-progress", {
          id,
          step: { phase: "กำลังอ่านความสว่างรายฉาก", pct, eta: 95, fps: null, bytes: 0 },
        });
      for (let pct = 0; pct < 100; pct += 20) {
        if (stops.delete(id)) throw { kind: "cancelled", title: "หยุดแล้ว", detail: ["ไฟล์ต้นฉบับไม่ถูกแตะ"] };
        tell(S.lightHold ?? pct);
        await wait(S.lightMs);
        if (S.lightHold !== null) pct = -20;
      }
      if (S.lightFail) throw { kind: "tool", title: "อ่านความสว่างรายฉากไม่ได้", detail: [S.lightFail] };
      return S.light;
    },
    venc_stop: (args) => (String(args.id).startsWith("light-") ? void stops.add(args.id) : venc_stop?.(args)),
    // เวลาแก้ไฟล์ หน้า MediaInfo จำผลไว้กับเลขนี้ · noStamp คือไดรฟ์หลุดหรือเช็กไม่ได้
    subdoc_stamp: async ({ path }) => {
      const f = Object.values(S.files).find((f) => f.path === path);
      if (S.noStamp || !f) throw "ไม่พบไฟล์";
      return [f.o?.size ?? 1, 1_766_500_000_000];
    },
    media_info: async ({ path }) => {
      const r = await S.base("media_info", { path }),
        v = Object.values(S.files).find((f) => f.path === path)?.o?.video,
        said = v && [v.dv && FORMAT.dv(v), v.plus && FORMAT.plus()].filter(Boolean).join(" / ");
      if (said) r.sections.find((c) => c.kind === "video").rows.push(["HDR format", said]);
      return r;
    },
  });
}
