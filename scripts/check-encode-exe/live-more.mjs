// สองรอบ ค่าที่มีเฉพาะตัวต้นฉบับ ค่าของตัวแก้เพิ่ม และตัวเข้ารหัสที่ล้มกลางทาง (แผน encode ชั้น 3.2)
import { writeFileSync } from "node:fs";
import { join } from "node:path";

export async function extras(w, mod, plain) {
  const { check } = w,
    // ชื่อญี่ปุ่นในไฟล์ที่ผู้ใช้เลือกเอง exe บางตัวเปิดเองไม่ได้
    points = join(w.TEMP, "จุด QP 日本.txt");
  writeFileSync(points, "0 I 20\n48 I 20\n");
  const twice = { rate: { mode: "bitrate", kbps: 2000, passes: 2 } },
    own = (params, more) => w.specFor("x265", mod.exe.id, { ...mod.speed, ...params }, more),
    runs = [
      { name: "x265mod สองรอบ", spec: own({}, twice), passes: 2 },
      ...(plain ? [{ name: "x264 สองรอบ", spec: w.specFor("x264", plain.exe.id, plain.speed, twice), passes: 2 }] : []),
      { name: "x265mod ไฟล์ QP", spec: own({ qpfile: points }), has: /--qpfile/ },
      {
        name: "x265mod ค่าที่มีเพิ่ม",
        spec: own({ "aq-mode": "3", "aq-bias-strength": "0.8" }),
        has: /aq-bias-strength[ =]0\.8/,
      },
    ];
  for (const r of runs) r.id = await w.queue(w.film("hdr10", r.name), r.spec);
  const items = await w.encode(runs.map((r) => r.id));
  for (const [i, { name, passes, has }] of runs.entries()) {
    if (!check(`${name} เสร็จ`, items[i].state === "done", w.said(items[i]))) continue;
    const { path, commands } = items[i].result;
    w.framesRight(name, path, "hdr10");
    // คำสั่งที่จดไว้มีขั้นห่อไฟล์กับรวมแทร็กด้วย นับเฉพาะที่ส่งภาพเข้าตัวเข้ารหัส
    const piped = commands.filter((c) => c.includes(" | ")).length;
    if (passes) check(`${name} รันสองรอบจริง`, piped === passes, piped);
    if (has) check(`${name} ค่าไปถึงคำสั่งจริง`, has.test(commands.join("\n")), commands);
  }
  const job = { ...items.at(-1).job, spec: w.specFor("x265", "", { qpfile: points }) },
    blocks = (await w.invoke("venc_check", { job })).filter((p) => p.block);
  check(
    "ค่าของตัวต้นฉบับใช้กับตัวที่แนบ เตือนก่อนเริ่ม",
    blocks.some((p) => p.field === "params.qpfile"),
    blocks,
  );
}

/** ตัวเข้ารหัสล้มแล้ว ffmpeg บ่นว่าท่อขาดตามมาทุกครั้ง ข้อความที่บอกคนต้องเป็นของตัวที่ล้มจริง */
export async function broken(w, mod) {
  const spec = w.specFor("x265", mod.exe.id, mod.speed, { extra: "--ctu 8" }),
    [bad] = await w.encode([await w.queue(w.film("hdr10", "ค่าผิด"), spec)]);
  w.check("ค่าที่ตัวเข้ารหัสไม่รับ จบเป็นไม่สำเร็จ", bad.state === "fail", bad.state);
  w.check("เหตุผลเป็นของตัวเข้ารหัสที่ล้ม", /max cu size/i.test(w.said(bad)), w.said(bad));
  w.check("ไม่โทษว่าท่อขาด", !/broken pipe|ท่อขาด|Error writing/i.test(w.said(bad)), w.said(bad));
}
