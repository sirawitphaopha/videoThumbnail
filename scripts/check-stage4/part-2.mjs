// part-2 · ส่วนหนึ่งของ check-stage4.mjs บรรทัด 237 ถึง 443 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ② ใส่ปกให้ MKV · เปลี่ยน JPG เป็น PNG · ③ ส่งออก MP4 · ④ กรณีที่ต้องไม่ทำ · ⑤ กดหยุดกลางทาง (ไฟล์ใหญ่ราว 1.6 GB ต่อจากคลิปเดิมแบบไม่แปลงใหม่)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  DIR,
  SRC,
  apply,
  check,
  choose,
  copyFileSync,
  coverSha,
  covers,
  existsSync,
  ident,
  inv,
  invTry,
  join,
  partials,
  plays10,
  probe,
  rmSync,
  sha,
  sleep,
  spawn,
  statSync,
  tool,
  tracks,
  waitScan,
  writeFileSync,
} from "./part-1.mjs";

// =====================================================================  ② ใส่ปกให้ MKV · เปลี่ยน JPG เป็น PNG
{
  const p = join(DIR, "ดาวเหนือ (2023).mkv");
  const before = probe(p),
    chBefore = (ident(p).chapters ?? []).length;
  const real0 = sha(p);
  await inv("dev_set_check", { path: p, status: "ok", sha256: real0 });
  const pc = await choose("poster.jpg");
  const res = await apply(p);
  const after = probe(p);
  const cv = covers(p);
  const lib = (await inv("get_library")).movies.find((m) => m.path === p);
  check(
    "ใส่ปกให้ MKV · ไฟล์แนบ cover.jpg ชนิด image/jpeg อันเดียว · ดึงออกมาแล้ว hash ตรงกับรูปที่ทำ",
    res.ok &&
      cv.length === 1 &&
      cv[0].file_name === "cover.jpg" &&
      cv[0].content_type === "image/jpeg" &&
      coverSha(p, cv[0]) === pc.sha,
    JSON.stringify(cv.map((a) => a.file_name)),
  );
  check(
    "ใส่ปกให้ MKV · ภาพ เสียง ซับ บท เท่าเดิมทุกแทร็ก · เล่น 10 วินาทีแรกไม่มีข้อผิดพลาด",
    JSON.stringify(tracks(before)) === JSON.stringify(tracks(after)) &&
      (ident(p).chapters ?? []).length === chBefore &&
      plays10(p),
    `${tracks(after).join(" ")} · บท ${chBefore}`,
  );
  check(
    "โปรแกรมแก้ไฟล์เอง ประวัติตรวจคงเดิม ค่า hash ที่จดไว้เป็นของไฟล์ใหม่ ไม่ขึ้นว่าไฟล์ถูกเปลี่ยน",
    lib?.status === "ok" && lib?.sha256 === sha(p) && lib?.sha256 !== real0,
    `${lib?.status} · ${lib?.sha256?.slice(0, 12)}`,
  );
  await inv("scan_library");
  const lib2 = (await waitScan()).movies.find((m) => m.path === p);
  check(
    "อ่านโฟลเดอร์ใหม่หลังแก้ไฟล์เอง ยังไม่ขึ้นว่าไฟล์ถูกเปลี่ยน ปกขึ้นชั้น",
    lib2?.status === "ok" && lib2?.hasCover && !!lib2?.thumb,
    `${lib2?.status} · ปก ${lib2?.hasCover}`,
  );
  const png = await choose("poster.png", "png");
  const res2 = await apply(p);
  const cv2 = covers(p);
  check(
    "เปลี่ยนปก JPG เป็น PNG · ชื่อ cover.png ชนิด image/png · ปกเก่าหายไป",
    res2.ok &&
      cv2.length === 1 &&
      cv2[0].file_name === "cover.png" &&
      cv2[0].content_type === "image/png" &&
      coverSha(p, cv2[0]) === png.sha,
    JSON.stringify(cv2.map((a) => `${a.file_name} ${a.content_type}`)),
  );
  const h = join(DIR, "Harbor Lights (2021).mkv");
  await choose("poster.jpg");
  const res3 = await apply(h);
  const cv3 = covers(h);
  check("MKV ที่มีปกอยู่แล้ว เปลี่ยนปกแล้วเหลือปกเดียว", res3.ok && cv3.length === 1, JSON.stringify(cv3.map((a) => a.file_name)));
}

// =====================================================================  ③ ส่งออก MP4
{
  const p = join(DIR, "ดาวเหนือ (2023).mkv");
  const info = await inv("poster_inspect", { path: p });
  const ass = info.streams.find((s) => s.codec === "ass");
  check("MKV มีซับ ASS · ส่งออก MP4 บอกว่าสีกับฟอนต์จะหาย", ass?.mp4 === "style", ass?.why ?? "");
  await choose("poster.jpg");
  const res = await apply(p, "mp4");
  const out = join(DIR, "ดาวเหนือ (2023).mp4");
  const j = existsSync(out) ? probe(out) : {};
  const pic = (j.streams ?? []).find((s) => s.disposition?.attached_pic === 1);
  const v = tracks(j);
  check(
    "ส่งออก MP4 · ปกมีป้ายเป็นภาพปก · ภาพเสียงไม่ได้แปลงใหม่ · ซับ SRT เข้าไปครบเป็น mov_text",
    res.ok &&
      !!pic &&
      v.includes("video:h264") &&
      v.includes("audio:aac") &&
      v.includes("audio:ac3") &&
      v.filter((x) => x === "subtitle:mov_text").length === 2,
    `${v.join(" ")} · ปก ${pic?.codec_name}`,
  );
  check(
    "ส่งออก MP4 จาก MKV ไฟล์ MKV เดิมย้ายไปไฟล์เดิม",
    existsSync(join(DIR, "ไฟล์เดิม", "ดาวเหนือ (2023).mkv")) && !existsSync(p),
  );
  const w = join(DIR, "Windows Audio (2012).mkv");
  const wi = await inv("poster_inspect", { path: w });
  const wma = wi.streams.find((s) => s.codec === "wmav2");
  const refuse = await apply(w, "mp4");
  check(
    "ไฟล์มีเสียงที่ MP4 ใส่ไม่ได้ ขึ้นข้อความเตือน ยังไม่ทำจนกว่าจะเลือก",
    wma?.mp4 === "no" && !refuse.ok && refuse.e.kind === "mp4" && existsSync(w),
    `${wma?.why} · ${refuse.e?.title}`,
  );
  await choose("poster.jpg");
  const ok = await apply(w, "mp4", { drop: [wma.index] });
  const wj = probe(join(DIR, "Windows Audio (2012).mp4"));
  check(
    "กดทิ้งแทร็กนั้นแล้ว ไฟล์ใหม่ไม่มีแทร็กนั้น",
    ok.ok && !(wj.streams ?? []).some((s) => s.codec_type === "audio"),
    tracks(wj).join(" "),
  );
}

// =====================================================================  ④ กรณีที่ต้องไม่ทำ
{
  // ไฟล์ปลายทางมีชื่อซ้ำอยู่แล้ว · ไม่เขียนทับ
  const p = join(DIR, "ไฟล์เดิม", "Paper Moons (2018).mov");
  const back = join(DIR, "Paper Moons (2018).mov");
  copyFileSync(p, back);
  const dummy = join(DIR, "Paper Moons (2018).mkv");
  const hd = sha(dummy);
  await choose("poster.jpg");
  const r = await apply(back);
  check(
    "ไฟล์ปลายทางมีชื่อซ้ำอยู่แล้ว ไม่เขียนทับ ขึ้นข้อความ",
    !r.ok && r.e.kind === "exists" && sha(dummy) === hd && existsSync(back),
    r.e?.title,
  );

  // ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น
  const held = join(DIR, "ขาดท้าย (2022).mkv");
  const h0 = sha(held);
  const holder = spawn(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      "$f=[IO.File]::Open($env:HOLD_PATH,'Open','Read','Read'); [Console]::Out.WriteLine('held'); [Console]::Out.Flush(); Start-Sleep -Seconds 60; $f.Close()",
    ],
    { env: { ...process.env, HOLD_PATH: held }, windowsHide: true },
  );
  await new Promise((ok) =>
    holder.stdout.on("data", (d) => {
      if (String(d).includes("held")) ok();
    }),
  );
  await choose("poster.jpg");
  const r2 = await apply(held);
  holder.kill();
  await new Promise((ok) => holder.on("exit", ok));
  check("ไฟล์ถูกเปิดอยู่ในโปรแกรมอื่น ขึ้นข้อความ ไฟล์ไม่ถูกแตะ", !r2.ok && r2.e.kind === "inuse" && sha(held) === h0, r2.e?.title);

  // ที่ว่างในไดรฟ์ไม่พอ · ตัวเทสหลอกว่าเหลือ 10 MB (คลิป 16 MB ต้องการราว 80 MB) · ใช้ไฟล์ที่ยังไม่เคยห่อเป็น MKV ชื่อไม่ชนกับข้อก่อน
  const fresh = join(DIR, "คลิปสั้น (2015).flv");
  copyFileSync(join(SRC, "Clip (2015).flv"), fresh);
  await inv("dev_fake_free", { bytes: 10 * 1024 * 1024 });
  await choose("poster.jpg");
  const r3 = await apply(fresh);
  await inv("dev_fake_free", { bytes: 0 });
  check(
    "ที่ว่างในไดรฟ์ไม่พอ ขึ้นต้องการเท่าไหร่ เหลือเท่าไหร่ และไม่เริ่มงาน",
    !r3.ok && r3.e.kind === "space" && /ต้องการ .+ แต่เหลือ 10 MB/.test(r3.e.detail[0]) && partials().length === 0,
    `${r3.e?.title} · ${r3.e?.detail?.[0]}`,
  );

  // ไฟล์ต้นทางเสียอยู่แล้ว · ตรวจก่อนห่อเป็น MKV จับได้
  const bad = join(DIR, "เสียกลางเรื่อง (2022).mkv");
  const hb = sha(bad);
  await choose("poster.jpg");
  const r4 = await apply(bad);
  check(
    "เปิดตรวจไฟล์ต้นทาง ไฟล์ที่เสียกลางเรื่องถูกบอกก่อนลงมือ ไฟล์ไม่ถูกแตะ",
    !r4.ok && r4.e.kind === "badsource" && sha(bad) === hb,
    `${r4.e?.title} · ${r4.e?.detail?.[0] ?? ""}`,
  );
}

// =====================================================================  ⑤ กดหยุดกลางทาง (ไฟล์ใหญ่ราว 1.6 GB ต่อจากคลิปเดิมแบบไม่แปลงใหม่)
{
  const list = join(DIR, "__list.txt");
  writeFileSync(
    list,
    Array.from({ length: 100 }, () => `file '${join(SRC, "The Last Orchard (2022).mp4").replace(/\\/g, "/")}'`).join(
      "\n",
    ),
  );
  const big = join(DIR, "หนังยาว (2020).mp4");
  tool("ffmpeg", ["-v", "error", "-nostdin", "-n", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", big]);
  rmSync(list);
  const hb = sha(big);
  await choose("poster.jpg");
  const t0 = Date.now();
  const running = invTry("poster_apply", {
    req: { path: big, output: "mkv", checkSource: false, checkOutput: true, original: "keep", drop: [] },
  });
  let seen = false;
  for (let i = 0; i < 200 && !seen; i++) {
    await sleep(50);
    seen = partials().length > 0;
  }
  await sleep(300);
  await inv("poster_cancel");
  const r = await running;
  await sleep(300);
  check(
    "กดหยุดกลางทาง ไฟล์ที่ทำค้างถูกลบ ไฟล์เดิม hash เท่าเดิม",
    seen &&
      !r.ok &&
      r.e.kind === "cancelled" &&
      partials().length === 0 &&
      sha(big) === hb &&
      !existsSync(join(DIR, "หนังยาว (2020).mkv")),
    `${r.e?.title} · ${(r.e?.detail ?? []).join(" / ")} · ${Date.now() - t0} ms · ขนาด ${(statSync(big).size / 1e9).toFixed(2)} GB`,
  );
}
