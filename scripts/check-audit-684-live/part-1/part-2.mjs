// part-2 · ส่วนหนึ่งของ part-1.mjs เนื้อในบล็อก if บรรทัด 250 ถึง 373 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  G,
  J,
  appDir,
  btn,
  check,
  dirname,
  esc,
  existsSync,
  id,
  inv,
  item,
  join,
  js,
  linked,
  measure,
  mkdirSync,
  readFileSync,
  recrop,
  reset,
  round,
  say,
  sleep,
  writeFileSync,
} from "./head.mjs";
import { b, cropBox, use } from "./part-1.mjs";

await item(28, async () => {
  // ใส่รายการปกทดสอบในทะเบียนปก จบแล้วเอาออก · เริ่มจากสภาพเดิมก่อนแก้ คือกรอบปกหน้าแบบตัดให้พอดี พร้อมปกนอนอีกรูป
  const j = use(J),
    CODE = "AUDIT684-028",
    file = join(appDir, "jav_covers", "covers.json"),
    had = existsSync(file),
    edit = (f, fn) => {
      if (!existsSync(f)) return;
      const o = JSON.parse(readFileSync(f, "utf8"));
      fn(o);
      writeFileSync(f, JSON.stringify(o));
    };
  const rec = async () => (await inv("jav_cover_list")).find((x) => x.code === CODE),
    ratio = (m) => m.w / m.h,
    pic = (l) => l.file ?? l.thumb;
  try {
    await reset({ p: j, g: { x: 0.526, w: 0.474 } }, { p: b, g: { x: 0.1, y: 0.1, w: 0.6, h: 0.5019 } });
    const w0 = await linked("wide");
    mkdirSync(dirname(file), { recursive: true });
    if (!had) writeFileSync(file, "{}");
    edit(file, (o) => {
      o[CODE] = {
        code: CODE,
        movieId: id,
        movieIds: [id],
        digital: j,
        dvd: null,
        chosen: "digital",
        x: 0.526,
        w: 0.474,
        method: "spine",
        confident: true,
        confirmed: true,
        linked: true,
        note: "",
        at: 0,
      };
    });
    const l0 = await linked("tall"),
      m0 = measure(pic(l0));
    check(28, "ปกที่ทำไว้ก่อนแก้ ถูกบีบจริงและโปรแกรมรู้ (ตัวคุม)", !round(m0) && (await rec())?.squeezed === true, say(m0));
    await inv("jav_cover_link", { code: CODE });
    const l = await linked("tall"),
      m = measure(pic(l)),
      w1 = await linked("wide");
    check(
      28,
      "กดแก้แล้ว วงกลมกลม ได้สัดส่วนปกดีวีดี 0.705",
      round(m) && Math.abs(ratio(m) - 0.705) < 0.003 && Math.abs(m.x - 0.5) < 0.02,
      say(m),
    );
    check(28, "ไม่ขึ้นว่าถูกบีบแล้ว", (await rec())?.squeezed === false);
    check(28, "ที่เก็บปกคงแบบเดิมของเรื่อง", l.store === l0.store && !!l.file === !!l0.file, `${l0.store} → ${l.store}`);
    check(
      28,
      "ปกนอนของเรื่องยังเป็นรูปเดิม กรอบที่ครอปไว้เดิม",
      w1?.source === w0.source && w0.geo?.w === 0.6 && JSON.stringify(w1.geo) === JSON.stringify(w0.geo),
      `กว้าง ${w0.geo?.w} → ${w1?.geo?.w}`,
    );
    await recrop();
    const o1 = await cropBox();
    check(28, "เปิดครอปใหม่ได้กรอบสัดส่วนจริง", Math.abs(o1.r - 0.705) < 0.01, o1);
    await btn("ตัดขอบ 2 : 3");
    await sleep(400);
    await js("document.querySelector('[data-use]').click()");
    await sleep(2000);
    await inv("link_confirm", { which: id });
    await sleep(400);
    const m2 = measure(pic(await linked("tall")));
    check(
      28,
      "เลือกตัดขอบ 2 : 3 เอง ได้ 2 : 3 วงกลมยังกลม ไม่ถูกบีบ",
      round(m2) && Math.abs(ratio(m2) - 2 / 3) < 0.003 && (await rec())?.squeezed === false,
      say(m2),
    );
    await esc();
    // เติมขอบกับตามรูปเดิมที่เลือกจากหน้าตั้งค่า ต้องใช้ตามที่เลือก (BUGS ข้อ 694.2)
    for (const [mode, name, want] of [
      ["pad", "เติมขอบ", 2 / 3],
      ["original", "ตามรูปเดิม", 1600 / 1076],
    ]) {
      await inv("jav_cover_update", {
        code: CODE,
        patch: { chosen: null, x: null, w: null, confirmed: true, geo: G({ mode }) },
      });
      await inv("jav_cover_link", { code: CODE });
      const t = await linked("tall"),
        q = measure(pic(t));
      check(
        28,
        `เลือก${name}แล้วจับคู่ ได้ตามที่เลือก ภาพไม่ถูกบีบ`,
        t.geo?.mode === mode && Math.abs(ratio(q) - want) < 0.005 && (mode === "pad" || round(q)),
        `${t.geo?.mode} ${say(q)}`,
      );
    }
    // ปกนอนที่โปรแกรมทำให้เอง ต้องเป็นปกกางเต็มใบ ไม่ตัดบนล่างลง 16 : 9 (BUGS ข้อ 694.7)
    await inv("jav_cover_update", {
      code: CODE,
      patch: { chosen: null, x: null, w: null, confirmed: true, geo: G({ mode: "free", x: 0.526, w: 0.474 }) },
    });
    await reset({ p: j, g: { mode: "free", x: 0.526, w: 0.474 } });
    const c0 = await linked("wide"),
      q0 = c0 && measure(pic(c0));
    check(
      28,
      "ปกนอนที่ทำไว้ก่อนแก้ โดนตัดบนล่างและโปรแกรมรู้ (ตัวคุม)",
      !!q0 && Math.abs(ratio(q0) - 16 / 9) < 0.01 && (await rec())?.squeezed === true,
      q0 ? say(q0) : "ไม่มีปกนอน",
    );
    await inv("jav_cover_link", { code: CODE });
    const q1 = measure(pic(await linked("wide")));
    check(
      28,
      "กดแก้แล้ว ปกนอนเห็นปกกางเต็มใบ วงกลมกลม",
      round(q1) && Math.abs(ratio(q1) - 1600 / 1076) < 0.005 && (await rec())?.squeezed === false,
      say(q1),
    );
  } finally {
    for (const f of [file, `${file}.bak`])
      edit(f, (o) => {
        delete o[CODE];
      });
  }
});
