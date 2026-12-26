// หาขอบดำ ดูภาพสลับเส้น หาจอดำต้นท้าย ของ Rust จำลอง แทน venc_look (BUGS ข้อ 1074 · ข้อตกลง 1.3 หัวข้อ 2)
// คิวหาให้เองหลังอ่านไฟล์เสร็จ ทีละเรื่อง ไม่แย่งเครื่องตอนกำลังแปลง · รันในหน้าเว็บหลัง simSeed ห้ามอ้างของข้างนอก
export function simLook(S) {
  const q = S.queue,
    /** งานที่หยุดได้ด้วย venc_stop เลขงาน -> สั่งหยุดแล้ว */
    running = new Map();
  let looking = null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const zero = { top: 0, bottom: 0, left: 0, right: 0 };

  /** ผลของไฟล์หนึ่ง ไฟล์ที่ไม่ได้บอกไว้ใน files เป็นหนังธรรมดา ไม่มีขอบ ไม่สลับเส้น */
  S.lookOf = (path) => {
    const own = S.fileOf(path).look ?? {},
      src = S.readSource(path);
    return {
      crop: { ...zero, sure: true, samples: src.duration > 120 ? 24 : 12 },
      scan: { kind: "progressive", order: "", share: 0, text: "ภาพปกติ ไม่ใช่ภาพสลับเส้น" },
      black: { start: 0, end: 0 },
      ...structuredClone(own),
    };
  };

  /** เรื่องถัดไปที่ยังไม่ได้หา รอให้การแปลงจบก่อน */
  function next() {
    if (looking || q.items.some((i) => i.state === "work")) return;
    const item = q.items.find((i) => i.source && !i.look);
    if (!item) return;
    looking = item.id;
    setTimeout(() => {
      looking = null;
      const still = q.items.find((i) => i.id === item.id);
      if (still && !still.look && still.source) {
        still.look = S.lookOf(still.job.src);
        S.learned(still);
      } else next();
    }, S.lookMs);
  }
  // อ่านไฟล์เสร็จ แปลงจบ หรือเปิดโปรแกรม ผ่านสองทางนี้ทุกครั้ง
  for (const key of ["changed", "readNext"]) {
    const was = S[key];
    S[key] = () => {
      was();
      next();
    };
  }

  /** งานที่หยุดกลางทางได้ คืนข้อผิดพลาดแบบเดียวกับที่ Rust คืน */
  S.stoppable = async (id, ms, make) => {
    const me = { dead: false };
    running.set(id, me);
    try {
      for (const end = Date.now() + ms; Date.now() < end && !me.dead;) await wait(Math.min(15, end - Date.now()));
      if (me.dead) throw S.fail("cancelled", "หยุดแล้ว", ["ไฟล์ต้นฉบับไม่ถูกแตะ"]);
      return make();
    } finally {
      if (running.get(id) === me) running.delete(id);
    }
  };
  S.halt = (id) => {
    const job = running.get(id);
    if (job) job.dead = true;
  };
  const stop = S.commands.venc_stop;
  Object.assign(S.commands, {
    venc_look: ({ path, id }) => {
      S.halt(id);
      return S.stoppable(id, S.lookMs, () => S.lookOf(path));
    },
    venc_stop: (a) => {
      S.halt(a.id);
      return stop(a);
    },
  });
}
