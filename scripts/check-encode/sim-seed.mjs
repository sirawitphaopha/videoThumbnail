// คิวตอนเปิดโปรแกรมจำลอง จากที่จดไว้หรือจากที่ตัวตรวจวางให้ (BUGS ข้อ 1069) · รันในหน้าเว็บหลัง simItems กับ simQueue ห้ามอ้างของข้างนอก
export function simSeed(S) {
  const q = S.queue,
    kept = JSON.parse(sessionStorage.getItem("enc-sim-queue") ?? "null"),
    seeded = (s) => {
      const file = S.files[s.file] ?? { path: s.path },
        preset = S.presets.find((p) => p.id === (s.preset ?? S.seedPreset)),
        item = S.newItem(
          { ...file, ...s, path: file.path },
          { spec: preset.spec, preset: preset.id, presetName: preset.name },
        );
      const { file: _f, path: _p, preset: _s, spec, crop = null, burn = null, ...rest } = s;
      if (spec) item.job.spec = S.fullSpec({ ...item.job.spec, ...structuredClone(spec) });
      Object.assign(item.job, { crop, burn });
      if (file.bad) item.bad = file.bad;
      else if (!s.reading) Object.assign(item, { source: S.readSource(file.path), look: S.lookOf(file.path) });
      S.autoTracks(item);
      if (s.state === "done") item.result = S.resultOf(item);
      if (s.state === "fail") item.problem = (file.fail ?? S.files.broken.fail).problem(S.nameOf(file.path));
      return Object.assign(item, rest);
    };
  /** วางคิวใหม่ทั้งก้อน ตัวตรวจใช้สลับสถานะโดยไม่ต้องโหลดหน้าใหม่ */
  S.load = (seed) => {
    S.pct.clear();
    Object.assign(q, { items: seed.map(seeded), broken: null, pausing: false, stopping: false });
    q.running = q.items.some((i) => i.state === "work");
    S.changed();
    S.readNext();
  };
  /** เปิดโปรแกรม เรื่องที่ค้างกลับเป็นรอ ไม่เริ่มเอง · เรียกหลังทุกส่วนพร้อม */
  S.open = () => {
    q.items = kept ? kept.map((i) => (i.state === "work" ? { ...i, state: "wait" } : i)) : S.seed.map(seeded);
    for (const i of q.items) if (i.result) S.disk.add(i.result.path);
    if (S.broken) Object.assign(q, { items: [], broken: S.broken });
    q.running = q.items.some((i) => i.state === "work");
    S.readNext();
  };
}
