// ฉากของข้อ 31 ถึง 45 ในรายงานตรวจ encode กับข้อความตอนใส่โปสเตอร์ (BUGS ข้อ 1241 1242)
import { sleep } from "../check-encode-live/guard.mjs";
import { poster } from "./poster.mjs";

const near = (a, b, off) => Math.abs(a / b - 1) <= off;

/** ใส่โปสเตอร์ให้เรื่องที่กำลังแปลง ต้องบอกว่าโปรแกรมใช้อยู่เอง ไม่ใช่ให้ปิดโปรแกรมเล่นหนัง */
export async function busyPoster({ t, check, add, spec, films, ours }) {
  const film = films.slow("กำลังแปลง.mkv"),
    slow = spec((s) => (s.video.params = { preset: "placebo" })),
    { id } = await add(film, slow),
    image = films.jpg("ปก.jpg");
  await t.invoke("venc_queue_start", { ids: [id] });
  await t.until(async () => (await ours())[0].state === "work", 20_000);
  await sleep(1500);
  const said = await poster(t, film, image).then(
    () => "ใส่ได้",
    (e) => String(e?.message ?? e),
  );
  check("ระหว่างนั้นเรื่องนี้ยังแปลงอยู่จริง", (await ours())[0].state === "work", (await ours())[0].state);
  check("ข้อ 1241 บอกว่าโปรแกรมกำลังแปลงเรื่องนี้อยู่เอง", said.includes("กำลังแปลงหนังเรื่องนี้ในคิว encode"), said);
  check("ข้อ 1241 ไม่บอกให้ปิดโปรแกรมเล่นหนัง", !said.includes("ปิดโปรแกรมเล่นหนัง"));
  await t.invoke("venc_queue_stop", {});
  await t.until(async () => (await ours())[0].state !== "work", 30_000);
  const after = await poster(t, film, image).then(
    () => "",
    (e) => String(e?.message ?? e),
  );
  check("ข้อ 1241 หยุดแล้วใส่โปสเตอร์ได้", after === "", after);
}

/** ข้อ 31 33 คาดขนาดตอนตั้งบิตเรต แล้วเทียบกับที่แปลงจริง */
export async function estimated({ t, check, add, convert, clear, spec, films }) {
  const film = films.plain("ตั้งบิตเรต.mkv", 60),
    rated = spec((s) => {
      Object.assign(s.video.rate, { mode: "bitrate", kbps: 800, passes: 1 });
      s.audio.mode = "none";
    }),
    { job } = await add(film, rated),
    e = await t.invoke("venc_estimate", { id: "claire-guess", job: { ...job, outDir: "" } });
  await clear();
  const made = await convert(film, rated),
    real = made.result?.size ?? 0;
  check("ข้อ 31 คาดขนาดใกล้ของจริงไม่เกินหนึ่งในสิบ", near(e.bytes, real, 0.1), { คาด: e.bytes, ได้: real });
  check("ข้อ 31 ของจริงไม่เกินช่วงบนที่บอก", real <= e.high * 1.02, { บน: e.high, ได้: real });
}

/** ข้อ 34 พิมพ์ค่าเพิ่มที่ทับช่องบนจอ */
export async function typed({ t, check, add, spec, films }) {
  const { job } = await add(films.plain("ค่าเพิ่ม.mkv"), spec()),
    ask = async (extra) => {
      const { video } = job.spec,
        found = await t.invoke("venc_check", { job: { ...job, spec: { ...job.spec, video: { ...video, extra } } } });
      return found.filter((p) => p.block && p.field === "video.extra").map((p) => p.text);
    };
  for (const extra of ["-crf:v 10", "-vframes 100", "-s 1280x720", "-maxrate 5M"])
    check(`ข้อ 34 ${extra} ไม่ให้เริ่ม และบอกเหตุ`, (await ask(extra)).length === 1, await ask(extra));
  check("ข้อ 34 -bf 3 ยังใช้ได้", !(await ask("-bf 3")).length, await ask("-bf 3"));
  // ตัวเข้ารหัสที่ทิ้งเฟรมนิ่ง เตือนก่อนเริ่มแต่ยังเริ่มได้ (BUGS ข้อ 1290)
  const theora = { ...job.spec.video, encoder: "theora", params: {} },
    told = await t.invoke("venc_check", { job: { ...job, spec: { ...job.spec, video: theora } } });
  check(
    "เลือก Theora แล้วเตือนเรื่องภาพนิ่งก่อนเริ่ม",
    told.some((p) => !p.block && p.text.includes("ภาพนิ่ง")),
    told,
  );
}

/** ข้อ 35 ไฟล์ทีวีที่เวลาเริ่มไกลจากศูนย์ และเฟรมเรตเปลี่ยนครึ่งหลัง ต้องรู้ตั้งแต่อ่านไฟล์ */
export async function lateStart({ t, check, spec, films, convert }) {
  const film = films.tv("ทีวี.ts"),
    source = await t.invoke("venc_source", { path: film });
  check("ข้อ 35 เห็นว่าเฟรมเรตเปลี่ยนกลางเรื่อง", source.video.vfr === true, source.video);
  const item = await convert(
    film,
    spec((s) => (s.audio.mode = "none")),
  );
  check("ข้อ 35 แปลงเสร็จ", item.state === "done", item.problem ?? item.state);
  check(
    "ข้อ 35 ไม่ต้องทำใหม่กลางทาง",
    !(item.result?.notes ?? []).some((n) => /เฟรมเรต|ทำใหม่|อีกรอบ/.test(n)),
    item.result?.notes,
  );
}
