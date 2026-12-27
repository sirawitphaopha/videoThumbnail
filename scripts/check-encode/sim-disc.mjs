// แผ่นหนัง ป้ายสามมิติ และแบ่งไฟล์ ของ Rust จำลอง disc_find disc_look disc_copy (แผน encode ชั้น 5.3 · BUGS ข้อ 1170)
// รันในหน้าเว็บหลัง simItems ห้ามอ้างของข้างนอก · ไฟล์ files.stereo มีป้ายสามมิติซ้ายขวา
// สั่งจากหน้าเว็บทาง window.__enc
//   discs[ที่อยู่] แผ่นที่มี หรือข้อความเหตุที่เปิดไม่ได้ · discMs หน่วงการอ่านแผ่น
//   discHold = 40 คัดลอกค้างที่ 40% · discFail = เลขเรื่องที่คัดลอกแล้วล้ม · discScar = เลขเรื่องที่แผ่นมีรอย · discCopies ที่สั่งคัดลอกมาทั้งหมด
export const DISC_DEFAULTS = {
  discs: null,
  discMs: 40,
  discHold: null,
  discFail: null,
  discScar: null,
  discCopyMs: 80,
};

export function simDisc(S) {
  const { DIR, video } = S.sample,
    say = (codec, ...langs) => langs.map((lang) => ({ codec, lang })),
    title = (id, minutes, o = {}) => ({
      id,
      seconds: minutes * 60,
      chapters: 12,
      size: minutes * 2.4e8,
      width: 1920,
      height: 1080,
      audio: say("DTS-HD Master Audio", "eng", "jpn"),
      subs: say("PGS", "eng", "tha"),
      ...o,
    });
  S.discs ??= {
    "D:\\แผ่น\\หนัง": {
      kind: "bluray",
      name: "SOME_MOVIE",
      titles: [title(800, 118), title(801, 117), title(12, 22, { chapters: 0, audio: say("AC-3", ""), subs: [] })],
      short: 31,
      broken: 0,
      over: 0,
    },
    "D:\\แผ่น\\ซีรีส์.iso": {
      kind: "dvd",
      name: "ซีรีส์",
      titles: [title(3, 25), title(1, 24.5), title(2, 24), title(4, 24)],
      short: 0,
      broken: 2,
      over: 3,
    },
    "D:\\แผ่น\\ล็อก": "แผ่นนี้เข้ารหัสกันสำเนาไว้ โปรแกรมนี้ไม่ถอดให้ เปิดได้เฉพาะแผ่นที่ไม่ได้เข้ารหัสหรือที่ถอดมาแล้ว",
  };
  S.files.stereo = {
    path: `${DIR}\\หนังสามมิติ.mkv`,
    o: { size: 9.4e9, duration: 6000, video: video({ view: "sbs" }) },
  };
  S.discCopies = [];
  const wait = (ms) => new Promise((go) => setTimeout(go, ms)),
    stops = new Set(),
    { venc_stop } = S.commands,
    problem = (kind, name, ...detail) => ({ kind, title: name, detail });
  Object.assign(S.commands, {
    disc_find: ({ paths }) => paths.filter((p) => S.discs[p]),
    disc_look: async ({ id, path }) => {
      await wait(S.discMs / 2);
      const disc = S.discs[path];
      window.__emit("venc-progress", { id, step: { phase: "กำลังอ่านเรื่องที่ 1 จาก 3", pct: 0, eta: null, fps: null } });
      await wait(S.discMs / 2);
      if (stops.has(id)) throw problem("cancelled", "หยุดแล้ว", "แผ่นไม่ถูกแตะ อ่านอย่างเดียว");
      if (!disc) throw problem("other", "ไม่เจอหนังแบบ Blu-ray หรือ DVD ในที่นี้");
      if (typeof disc === "string") throw problem("other", disc);
      return disc;
    },
    disc_copy: async ({ id, pick }) => {
      S.discCopies.push(structuredClone(pick));
      for (let pct = 0; pct <= 100; pct += 20) {
        window.__emit("venc-progress", { id, step: { phase: "กำลังคัดลอกจากแผ่น", pct, eta: null, fps: null } });
        await wait(S.discCopyMs / 5);
        while (S.discHold !== null && pct >= S.discHold && !stops.has(id)) await wait(20);
        if (stops.has(id)) throw problem("cancelled", "หยุดแล้ว", "แผ่นไม่ถูกแตะ อ่านอย่างเดียว");
      }
      if (S.discFail === pick.title) throw problem("tool", "คัดลอกจากแผ่นไม่สำเร็จ", "แผ่นอาจอ่านไม่ได้บางช่วง");
      const notes = S.discScar === pick.title ? ["แผ่นมีจุดที่อ่านแล้วไม่เรียบร้อย 3 จุด เช็ดแผ่นแล้วคัดลอกใหม่ได้"] : [];
      return { path: `${pick.dir}\\${pick.name}.mkv`, notes };
    },
    venc_stop: (args) => (String(args.id).startsWith("disc-") ? void stops.add(args.id) : venc_stop?.(args)),
  });
}
