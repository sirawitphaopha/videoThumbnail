// หน้าเทียบเฟรมกับคะแนนทั้งไฟล์ ในหน้า encode จำลอง (แผน encode ชั้น 4.2) · รองรับเฉพาะที่ห้องลองค่ากับชั้นไฟล์ที่แปลงส่งไป
// หน้าเทียบเองตรวจกับ check-compare/sim.mjs · ที่นี่มีไว้ดูว่ากดภาพแล้วไปถูกไฟล์ ถูกเฟรม · รันในหน้าเว็บก่อน simScore ห้ามอ้างของข้างนอก
//   cmpShots ทุกครั้งที่ขอภาพ [{ path, at, frame }] · frame นับในต้นฉบับ อ่านจากเวลาในไฟล์ลอง ไม่ได้เอามาจากที่หน้าจอบอก
export function simLabCompare(S) {
  const same = (path) => (f) => f.path === path;
  /** ไฟล์ที่แปลงแล้วในชั้น ภาพเสียไปเท่ากับ crf ที่ใช้ */
  const madeOf = (path) => {
    const item = S.shelfList().find(same(path));
    return item && { item, spec: S.shelfInside.get(item.id).spec };
  };
  /** ต้นฉบับภาพไม่เสีย ไฟล์ลองกับไฟล์ที่แปลงเสียตามค่าที่ใช้ · truth เวลาของต้นฉบับตรงวินาทีแรกของไฟล์นี้ */
  S.filmOf = (path) => {
    const lab = S.labFiles.get(path),
      made = !lab && madeOf(path),
      { duration, video } = S.readSource(lab?.src ?? made?.item?.src ?? path),
      whole = { seconds: duration, fps: video.fps, video, loss: 0, truth: 0, notes: [] };
    if (lab)
      return {
        ...whole,
        seconds: lab.scene.to - lab.scene.from,
        loss: lab.loss,
        truth: lab.scene.from,
        lab: lab.value,
      };
    return made ? { ...whole, loss: made.spec.video.rate.crf || 20, made: made.item } : whole;
  };
  /** Rust จดคะแนนลง encodes.json เองเมื่อวัดคู่ของมัน */
  S.keepScore = (a, b, { kind, mean, low1, min, worst, frames }) => {
    const made = madeOf(b);
    if (made?.item.src !== a) return;
    S.shelfInside.get(made.item.id).score = { kind, value: mean, low1, min, worst, frames };
    window.__emit("venc-shelf", null);
  };

  /** ภาพที่ส่งไป { ที่อยู่ภาพ: { value, scene, frame } } */
  const pictures = new Map();
  S.labAbout = (url) => pictures.get(url) ?? null;
  /** ภาพของระดับหนึ่งกลางฉาก เลขเฟรมนับในต้นฉบับ สีบอกว่าของค่าไหน */
  S.labPicture = (value, scene, frame, { width, height }) => {
    const hue = Math.round(S.labMixed(`สี${value}`) * 360),
      url = `data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 320 180" preserveAspectRatio="none"><rect width="320" height="180" fill="hsl(${(frame * 7) % 360} 40% 30%)"/><rect x="0" y="150" width="320" height="30" fill="hsl(${hue} 70% 45%)"/><circle cx="${40 + (frame % 96) * 2.5}" cy="62" r="24" fill="#fff" opacity=".55"/><text x="12" y="172" font-size="20" font-family="Tahoma" fill="#fff">ค่า ${value || "ตัวที่แนบ"} เฟรม ${frame}</text></svg>`,
      )}`;
    // หน้าเทียบขอเฟรมเดียวกันของค่าเดียวกันได้ภาพเดียวกัน เจ้าของเดิมคือแถวในห้อง
    if (!pictures.has(url)) pictures.set(url, { value, scene, frame });
    return url;
  };

  const label = ({ vary, value }) =>
    vary.exe ? `ตัวเข้ารหัส ${value || "ที่แนบ"}` : `${vary.field.replace(/^(rate|params)\./, "")} ${value}`;
  function fileOf(path) {
    const film = S.filmOf(path),
      { video } = film,
      lab = S.labFiles.get(path);
    if (!lab && path.includes("\\tmp\\lab\\")) throw "ไฟล์ลองถูกลบไปแล้ว";
    return {
      path,
      label: lab ? label(lab) : S.nameOf(path).replace(/\.[^.]+$/, ""),
      kind: lab || film.made ? "encoded" : "original",
      offset: film.truth,
      sure: "known",
      facts: {
        codec: video.codec.toUpperCase(),
        width: video.width,
        height: video.height,
        fps: video.fps,
        bits: video.bits,
        hdr: video.hdr,
        kbps: lab ? 4200 : 28_000,
        size: Math.round(film.seconds * (lab ? 525_000 : 3_500_000)),
        line: lab ? `x265 ${label(lab)}` : "",
      },
    };
  }
  S.cmpShots = [];
  Object.assign(S.commands, {
    cmp_open: ({ paths }) => {
      const files = [],
        notes = [];
      for (const path of paths)
        try {
          files.push(fileOf(path));
        } catch (e) {
          notes.push(`เปิด ${S.nameOf(path)} ไม่ได้ ${e}`);
        }
      return { files, base: files[0]?.path ?? "", notes };
    },
    cmp_pick: () => [],
    cmp_match: () => ({ offset: 0, score: 0.98, sure: "matched" }),
    cmp_sets: () => ({ items: [], broken: null }),
    cmp_keep: () => null,
    cmp_diff: ({ a }) => a,
    cmp_frame: ({ set, at, path }) => {
      const file = set.files.find(same(path)),
        { fps, video, seconds, truth, lab } = S.filmOf(path),
        time = at - file.offset,
        inside = Math.round(time * fps);
      if (inside < 0 || time >= seconds) throw `เวลานี้อยู่นอกช่วงของไฟล์ ${file.label}`;
      const frame = inside + Math.round(truth * fps),
        { width, height } = video;
      S.cmpShots.push({ path, at, frame });
      return {
        path,
        file: S.labPicture(lab ?? "ต้นฉบับ", null, frame, { width, height }),
        frame: inside,
        pts: inside / fps,
        type: "P",
        width,
        height,
        shown: { width, height },
        notes: [],
      };
    },
    /** ฉากที่จำไว้ของเรื่องนี้ ให้เปลี่ยนแทนฉากที่โปรแกรมเลือก · labSaved [{ id, name, from, to }] */
    scene_list: ({ path }) => ({
      items: S.labSaved.map(({ id, name, from, to }) => ({
        id,
        made: 1_798_000_000_000,
        movie: null,
        adult: false,
        title: S.nameOf(path ?? ""),
        file: { path: path ?? "", size: 1, duration: 60 },
        here: true,
        from,
        to,
        frames: [Math.round(from * 24), Math.round(to * 24) - 1],
        name,
        note: "",
        tags: [],
        poses: [],
        liked: false,
        cover: null,
      })),
      broken: null,
    }),
    scene_strip: ({ path, times }) => {
      const { fps } = S.filmOf(path);
      return times.map((at) => S.labPicture("ต้นฉบับ", null, Math.round(at * fps), { width: 320, height: 180 }));
    },
  });
}
