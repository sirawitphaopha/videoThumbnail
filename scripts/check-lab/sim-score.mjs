// คะแนนภาพของ Rust จำลอง สูตรที่ได้เลขเดิมทุกครั้ง กับคำสั่ง cmp_score ที่วัดทั้งไฟล์ (แผน encode ชั้น 4.2 · รูปคำตอบอยู่ต้นไฟล์ 4.2-ตัวตรวจ.md)
// ใช้สองที่ หน้าเทียบจำลอง (check-compare/sim.mjs) กับหน้า encode จำลอง (check-encode/sim.mjs) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// S.filmOf(ที่อยู่ไฟล์) ของแต่ละที่ตอบ { seconds, fps, loss, truth } · loss คือภาพเสียไปแค่ไหน 0 คือเหมือนต้นฉบับทุกจุด หน่วยเดียวกับ crf · truth ระยะที่ถูกของไฟล์นั้น
export function simScore(S) {
  const sleep = (ms) => new Promise((go) => setTimeout(go, ms)),
    WORST = 5,
    POINTS = 2000,
    /** ภาพแบบเดียวกัน คนละแบบวัดได้เลขคนละช่วง เขียนชื่อผิดตัวจึงจับได้ · butteraugli มากคือแย่ */
    LAW = {
      ssimulacra2: (loss, hard) => 100 - loss * (0.5 + hard * 0.5),
      vmaf: (loss, hard) => 100 - loss * (0.13 + hard * 0.21),
      xpsnr: (loss, hard) => 52 - loss * (0.31 + hard * 0.27),
      butteraugli: (loss, hard) => loss * (0.031 + hard * 0.047),
    };
  /** ฉากตรงเวลานี้เข้ารหัสยากแค่ไหน 0 ถึง 1 · มีจุดยากจัดหนึ่งจุดทุก 40 วินาที ให้กราฟมีหลุมที่กดได้ */
  const hardAt = (at) => {
    const near = Math.abs((at % 40) - 23.5);
    return Math.min(1, 0.32 + 0.2 * Math.sin(at * 0.9) * Math.cos(at * 0.17) + Math.max(0, 0.5 - near * 0.8));
  };
  const round = (v) => Math.round(v * 1000) / 1000;
  const upsideDown = (kind) => kind === "butteraugli";
  /** ตัวแย่สุดขึ้นก่อน */
  const badFirst = (kind) => (a, b) => (upsideDown(kind) ? b.value - a.value : a.value - b.value);

  /** Score จากค่าของทุกเฟรมที่วัด [{ at, value }] */
  function summed(kind, measured, notes = []) {
    const sorted = measured.toSorted(badFirst(kind)),
      low = sorted.slice(0, Math.max(1, Math.round(sorted.length / 100))),
      mean = (list) => round(list.reduce((n, x) => n + x.value, 0) / list.length),
      worst = [];
    for (const spot of sorted) {
      if (worst.length === WORST) break;
      if (worst.every((x) => Math.abs(x.at - spot.at) >= 1)) worst.push(spot);
    }
    return {
      kind,
      mean: mean(measured),
      low1: mean(low),
      min: sorted[0].value,
      worst,
      frames: measured.length,
      notes,
      why: "",
    };
  }
  /** วัดเฟรมตรงเวลาเหล่านี้ */
  S.scoreAt = (kind, loss, times, notes) =>
    summed(
      kind,
      times.map((at) => ({ at: round(at), value: round(LAW[kind](loss, hardAt(at))) })),
      notes,
    );
  S.noScore = (kind, why) => ({ kind, mean: null, low1: null, min: null, worst: [], frames: 0, notes: [], why });

  /** งานวัดที่ทำอยู่ เลขงานกับสั่งหยุดแล้วหรือยัง */
  const measuring = new Map();
  /** ทุกครั้งที่วัดทั้งไฟล์ { ask, answer } ให้ตัวตรวจเทียบกับที่เห็นบนจอ */
  S.scored = [];
  const stopped = () => ({ kind: "cancelled", title: "หยุดแล้ว", detail: ["ไฟล์หนังไม่ถูกแตะ"] });

  S.scoreCommands = {
    cmp_score: async (ask) => {
      const { a, b, kind, id = "", offset } = ask,
        [base, film] = [S.filmOf(a), S.filmOf(b)];
      if (!LAW[kind]) throw `ไม่รู้จักแบบวัด ${kind}`;
      if (S.scoreFail) throw S.scoreFail;
      measuring.set(id, false);
      try {
        for (let n = 1; n <= 10; n++) {
          await sleep(S.scoreMs / 10);
          while (S.scoreHold && n === 5 && !measuring.get(id)) await sleep(15);
          if (measuring.get(id)) throw stopped();
          window.__emit("venc-progress", {
            id,
            step: { phase: "กำลังวัดคะแนนทั้งไฟล์", pct: n * 10, eta: 10 - n, fps: 48.2, bytes: 0 },
          });
        }
      } finally {
        measuring.delete(id);
      }
      const shift = offset ?? film.truth ?? 0,
        // เทียบคนละเฟรม คะแนนตกชัด เหมือนของจริงที่เลื่อนหนึ่งเฟรม
        loss = Math.abs(shift - (film.truth ?? 0)) > 0.5 / base.fps ? 90 : film.loss,
        from = Math.max(0, shift),
        to = Math.min(base.seconds, film.seconds + shift),
        every = Math.max(1, Math.ceil(((to - from) * base.fps) / 7200)),
        step = every / base.fps,
        times = Array.from({ length: Math.floor((to - from) / step) }, (_, i) => from + i * step),
        score = S.scoreAt(kind, loss, times, film.notes ?? []),
        width = Math.ceil(times.length / POINTS),
        points = [];
      for (let i = 0; i < times.length; i += width) {
        const [{ at, value }] = S.scoreAt(kind, loss, times.slice(i, i + width)).worst;
        points.push([at, value]);
      }
      const answer = { ...score, points };
      S.scored.push({ ask, answer });
      S.keepScore?.(a, b, answer);
      return answer;
    },
    lab_stop: ({ id }) => {
      if (measuring.has(id)) measuring.set(id, true);
    },
  };
}
