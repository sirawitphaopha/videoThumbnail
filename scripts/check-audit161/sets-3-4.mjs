// sets-3-4 · ส่วนหนึ่งของ check-audit161.mjs แบ่งตามหัวข้อ (BUGS ข้อ 936) ไฟล์หลักนำเข้าตามลำดับ ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { BASE, MOVIE, T, click, clickText, mod, nav, over, pick, text, wait } from "./helpers.mjs";
import "./sets-1-2.mjs";

// ชุด 3 ----------------------------------------------------------------
/** หน้าจับคู่ปก ตารางตรวจผล */
const linkTable = async (p) => {
  await nav(p, "จับคู่ปก");
  await wait(p, 500);
  if (!(await p.$("[data-link-row]"))) {
    await click(p, "[data-link-open]");
  }
  await p.waitForSelector("[data-link-row]");
  await wait(p, 300);
};
/** เนื้อไฟล์โค้ดตามที่อยู่ในดิสก์ (vite ?raw ส่งเป็น export default "…" ถอดกลับเป็นข้อความ) */
const SRC = async (file) => {
  const t = await (await fetch(`${BASE}/${file}?raw`)).text();
  const m = /^export default (".*");?\s*$/s.exec(t);
  return m ? JSON.parse(m[1]) : t;
};
const toastText = (p) => p.evaluate(() => document.querySelector(".toasts")?.innerText ?? "");
T[69] = async (p, check) => {
  const rt = await SRC("src/pages/link/ReviewTable.tsx"),
    lj = await SRC("src/lib/linkJob.ts"),
    dr = await SRC("src/pages/link/useBoardDrag.ts");
  check(
    "69 ตารางตรวจผลหาภาพปกจากแผนที่ที่ทำครั้งเดียว ไม่ค้นทั้งคลังทุกแถว",
    rt.includes("coverOf.get(r.id)") && !/movies\.find\(\(x\) => x\.id === r\.id\)/.test(rt),
  );
  check(
    "69 ภาพเล็กที่เสร็จรวมเป็นชุดก่อนแจ้งหน้าจอ และเงาที่ลากบนกระดานวาดครั้งเดียวต่อเฟรม",
    lj.includes("flushThumbs") && dr.includes("requestAnimationFrame(flush)"),
  );
  // ทำงานจริง ภาพปกที่มีอยู่ยังขึ้นในแถว · ภาพเล็กที่แจ้งมาหลายรูปติดกันขึ้นครบหลังรวมชุด
  await linkTable(p);
  const imgs = await p.evaluate(async () =>
    (await window.__TAURI_INTERNALS__.invoke("link_images")).slice(0, 5).map((i) => i.path),
  );
  await nav(p, "จับคู่ปก");
  await click(p, "[data-link-goboard]").catch(() => {});
  await wait(p, 500);
  await p.evaluate(
    (ps) =>
      ps.forEach((x, i) =>
        window.__emit("link-thumb", { path: x, thumb: `data:image/gif;base64,R0lGODlhAQABAAAAACw=#${i}` }),
      ),
    imgs,
  );
  await wait(p, 250);
  const got = await p.evaluate(
    (ps) =>
      ps.filter((x, i) => [...document.querySelectorAll("img")].some((im) => im.getAttribute("src")?.endsWith("#" + i)))
        .length,
    imgs,
  );
  check(
    "69 ภาพเล็กห้ารูปที่แจ้งติดกันขึ้นบนกระดานครบหลังรวมชุด",
    imgs.length === 0 || got === imgs.length,
    `${got} จาก ${imgs.length}`,
  );
};
T[70] = async (p, check) => {
  await linkTable(p);
  const none = await p.evaluate(() => document.querySelector("[data-link-status=none] [data-link-tick]")?.title);
  check("70 ช่องติ๊กของแถวที่ยังไม่มีรูปบอกเหตุผล", none?.includes("ยังไม่มีรูป"), none);
  // เอาติ๊กออกทุกแถวแล้วดูปุ่มยืนยันที่ติ๊กไว้
  await over(
    p,
    "link_row_update",
    `const r = await window.__fxOverBase.link_state(a); r.rows.forEach((x) => { x.ticked = false; }); return r;`,
  );
  await p.evaluate(() => document.querySelector("[data-link-tick][aria-checked=true]")?.click());
  await wait(p, 400);
  const tk = await p.evaluate(() => {
    const b = document.querySelector("[data-link-confirm-ticked]");
    return { dis: b.getAttribute("aria-disabled"), title: b.title };
  });
  check(
    "70 ปุ่มยืนยันคู่ที่ติ๊กไว้ตอนยังไม่ได้ติ๊ก บอกเหตุผลติดปุ่ม",
    tk.dis === "true" && tk.title.includes("ยังไม่ได้ติ๊ก"),
    JSON.stringify(tk),
  );
  // กดหยุดระหว่างยืนยัน ปุ่มบอกว่ารับคำสั่งแล้วและกดซ้ำไม่ได้
  await over(
    p,
    "link_confirm",
    `await new Promise((ok) => setTimeout(ok, 4000)); return { done: 0, failed: 0, stopped: true, notes: [], reply: await window.__fxOverBase.link_state(a) };`,
  );
  await over(p, "link_cancel", `window.__cancels = (window.__cancels ?? 0) + 1; return null;`);
  await click(p, "[data-link-confirm-all]");
  await p.waitForSelector("[data-link-stop]", { timeout: 4000 });
  await click(p, "[data-link-stop]");
  await wait(p, 150);
  await click(p, "[data-link-stop]");
  await wait(p, 150);
  const st = await p.evaluate(() => {
    const b = document.querySelector("[data-link-stop]");
    return { txt: b?.innerText.trim(), dis: b?.getAttribute("aria-disabled"), n: window.__cancels };
  });
  check(
    "70 กดหยุดแล้วปุ่มขึ้นว่ากำลังหยุดหลังคู่นี้ กดซ้ำไม่ส่งคำสั่งซ้ำ",
    st.txt === "กำลังหยุดหลังคู่นี้…" && st.dis === "true" && st.n === 1,
    JSON.stringify(st),
  );
  await wait(p, 4200);
};
T[72] = async (p, check) => {
  await linkTable(p);
  await over(
    p,
    "link_row_update",
    `const r = await window.__fxOverBase.link_state(a); r.rows[0].status = "saved"; return r;`,
  );
  await p.evaluate(() => document.querySelector("[data-link-tick]")?.click());
  await wait(p, 400);
  await p.evaluate(() => window.__applyTone("night"));
  await wait(p, 300);
  const r = await p.evaluate(() => {
    const sv =
      document.querySelector("[data-link-savedtick]") ??
      document.querySelector("[data-link-status=saved] svg[aria-label='บันทึกแล้ว']");
    const probe = document.createElement("i");
    probe.style.color = "var(--ok-ink)";
    document.body.append(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return { stroke: sv?.getAttribute("stroke"), color: sv ? getComputedStyle(sv).color : null, want };
  });
  check(
    "72 ติ๊กบันทึกแล้วในแถวใช้สีจากตัวแปรโทน ไม่ใช่รหัสสีตายตัว",
    r.stroke === "currentColor" && r.color === r.want,
    JSON.stringify(r),
  );
};
T[73] = async (p, check) => {
  await nav(p, "จับคู่ปก");
  await wait(p, 400);
  await click(p, "[data-link-goboard]").catch(() => {});
  await wait(p, 500);
  await over(p, "link_add_images", `throw "ไดรฟ์ C เต็ม";`);
  await over(p, "link_state", `throw "อ่านไฟล์สถานะไม่ได้";`);
  await pick(p, "D:\\รูปปก\\รูปใหม่.jpg");
  await p.evaluate(() =>
    [...document.querySelectorAll(".addbtn")]
      .find((b) => b.innerText.includes("รูป") && !b.dataset.boardAddImages)
      ?.click(),
  );
  await wait(p, 600);
  const t = await toastText(p);
  check(
    "73 เพิ่มรูปไม่สำเร็จแล้วอ่านสถานะซ้ำก็ล้ม ขึ้นแถบแดงทั้งสองเรื่อง ไม่หลุดเงียบ",
    t.includes("มีไฟล์ที่ไม่รับ") && t.includes("อ่านสถานะกระดานไม่สำเร็จ"),
    t,
  );
};
T[79] = async (p, check) => {
  await over(
    p,
    "font_info",
    `return { path: a.path, file: "Sarabun-Bold.ttf", names: ["Sarabun Bold"], size: 90000 };`,
  );
  await nav(p, "เสียงและซับ");
  await wait(p, 300);
  await p.evaluate((x) => window.__emit("tauri://drag-drop", { paths: [x], position: { x: 700, y: 400 } }), MOVIE);
  await wait(p, 1500);
  const before = await text(p, "[data-summary]");
  await p.evaluate(() =>
    window.__emit("tauri://drag-drop", { paths: ["D:\\ฟอนต์\\Sarabun-Bold.ttf"], position: { x: 700, y: 400 } }),
  );
  await wait(p, 800);
  const after = await text(p, "[data-summary]");
  check(
    "79 ลากฟอนต์มาฝังอย่างเดียว แถบสรุปบอกว่าฝังฟอนต์เพิ่ม ไม่บอกว่าเหมือนไฟล์เดิม",
    before?.includes("เหมือนไฟล์เดิม") && after?.includes("ฝังฟอนต์เพิ่ม 1 ไฟล์") && !after.includes("เหมือนไฟล์เดิม"),
    `${before} → ${after}`,
  );
};
T[81] = async (p, check) => {
  await nav(p, "เสียงและซับ");
  await wait(p, 300);
  await p.evaluate((x) => window.__emit("tauri://drag-drop", { paths: [x], position: { x: 700, y: 400 } }), MOVIE);
  await wait(p, 1500);
  const subRow = async () => {
    if (await p.$("[data-main-panel]")) return;
    await p.evaluate(() => {
      const r =
        [...document.querySelectorAll("[data-trk]")].find(
          (x) => /SRT|ASS|PGS|ซับ/.test(x.innerText) && x.querySelector("[data-trk-kind=subtitle], .ksub") !== null,
        ) ?? [...document.querySelectorAll("[data-trk]")].reverse().find((x) => /SRT|ASS|PGS/.test(x.innerText));
      r?.click();
    });
    await wait(p, 400);
  };
  await subRow();
  const mkv = await p.evaluate(() => document.querySelector("[data-main-panel]")?.parentElement?.innerText ?? "");
  await clickText(p, "MP4", "button,[role=tab],[role=radio]").catch(() => {});
  await wait(p, 400);
  await subRow();
  const mp4 = await p.evaluate(() => document.querySelector("[data-main-panel]")?.parentElement?.innerText ?? "");
  if (process.env.SHOTS)
    await (await p.$("[data-main-panel]"))?.evaluate((e) => e.parentElement.scrollIntoView({ block: "center" }));
  check("81 คำอธิบายซับหลักของ MKV ยังบอกว่าไม่เลือกแล้วเปิดแบบไม่มีซับ", mkv.includes("เปิดแบบไม่มีซับ"), mkv);
  check(
    "81 เลือกไฟล์ที่ได้เป็น MP4 คำอธิบายบอกว่าโปรแกรมเล่นจะเปิดซับแรกให้เอง",
    mp4.includes("MP4") && mp4.includes("ซับแรก") && !mp4.includes("เปิดแบบไม่มีซับ"),
    mp4,
  );
};

// ชุด 4 ----------------------------------------------------------------
/** หน้าเสียงและซับ ใส่หนังทดสอบ */
const avMovie = async (p) => {
  await nav(p, "เสียงและซับ");
  await wait(p, 300);
  await p.evaluate((x) => window.__emit("tauri://drag-drop", { paths: [x], position: { x: 700, y: 400 } }), MOVIE);
  await wait(p, 1500);
};
const avDrop = (p, path) =>
  p.evaluate((x) => window.__emit("tauri://drag-drop", { paths: [x], position: { x: 700, y: 400 } }), path);
T[80] = async (p, check) => {
  const r = await mod(
    p,
    "/src/pages/av/useAvSummary.ts",
    `
    const t = (convert, extra = {}) => ({ duration: 1000, codec: "pcm_s24le", bits: 24, channels: 6, rate: 48000, bytes: 500e6, bitrate: null, convert, ...extra });
    return { flac: m.convBytes(t({ codec: "flac", channels: 2, rate: 48000, p: {} })), opus: m.convBytes(t({ codec: "opus", p: { bitrate: 160 } })),
      nob: m.convBytes(t({ codec: "aac", p: {} })), speed: m.convBytes(t({ codec: "opus", speed: [25, 24], p: { bitrate: 160 } })),
      none: m.convBytes(t(null)), raw: m.rawBytes(t(null, { bytes: null, bitrate: 640000 })) };`,
  );
  check(
    "80 ขนาดเสียงหลังแปลงคิดสูตรเดียวกับ conv_estimate ฝั่ง Rust",
    Math.round(r.flac) === 172800000 &&
      r.opus === 20000000 &&
      r.nob === 40000000 &&
      Math.round(r.speed) === Math.round(((1000 * 25) / 24) * 20000) &&
      r.none === null &&
      r.raw === 80000000,
    JSON.stringify(r),
  );
  const src = await SRC("src/pages/av/useAvSummary.ts");
  check(
    "80 ขนาดที่คาดข้างปุ่มรวมใช้ขนาดหลังแปลง และไม่มีบรรทัด addedBytes ที่ได้ศูนย์เสมอ",
    src.includes("convBytes(t)") && !src.includes("const addedBytes"),
  );
};
T[82] = async (p, check) => {
  await avMovie(p);
  await clickText(p, "MP4");
  await wait(p, 300);
  // ลากรูปแรกนอกช่องปก การ์ดโปสเตอร์เปิด (รูปลงช่องปกตั้ง) แล้วลากรูปที่สองลงช่องปกนอนตรง ๆ
  await avDrop(p, "D:\\รูปปก\\ปกตั้ง.jpg");
  await p.waitForSelector("[data-use]", { timeout: 5000 });
  await wait(p, 300);
  await click(p, "[data-use]");
  await p.waitForSelector("[data-drop=cover_land]", { timeout: 5000 });
  await wait(p, 300);
  await p.evaluate(() => document.querySelector("[data-drop=cover_land]").scrollIntoView({ block: "center" }));
  await wait(p, 300);
  await p.evaluate(() => {
    const r = document.querySelector("[data-drop=cover_land]").getBoundingClientRect();
    window.__emit("tauri://drag-drop", {
      paths: ["D:\\รูปปก\\ปกนอน.jpg"],
      position: { x: (r.left + r.width / 2) * devicePixelRatio, y: (r.top + r.height / 2) * devicePixelRatio },
    });
  });
  await p.waitForSelector("[data-use]", { timeout: 5000 });
  await wait(p, 300);
  await click(p, "[data-use]");
  await wait(p, 900);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ข้อ-82-ปกนอน.png` });
  const w = await text(p, "[data-mp4land]");
  check("82 เลือก MP4 แล้วใส่ปกนอนใหม่ ขึ้นคำเตือนก่อนรวมว่า MP4 เก็บได้แค่ปกตั้ง", !!w && w.includes("ปกตั้ง"), w);
  const src = await SRC("src/pages/av/useAvSummary.ts");
  check(
    "82 ปกนอนใน MP4 ไม่นับเป็นของเปลี่ยนในแถบสรุป",
    src.includes(`(output !== "mp4" && covers.cover_land.mode !== "keep")`) && /\|\|\s*coverCounts \|\|/.test(src),
  );
  await clickText(p, "MKV (แนะนำ)");
  await wait(p, 300);
  check("82 กลับเป็น MKV คำเตือนปกนอนหาย", (await p.$("[data-mp4land]")) === null);
};
T[83] = async (p, check) => {
  await nav(p, "ตั้งค่า");
  await p.waitForSelector("[data-setnav=poster]");
  await click(p, "[data-setnav=poster]");
  await wait(p, 300);
  await click(p, "[role=switch][aria-label='ตรวจไฟล์ใหม่หลังห่อเป็น MKV']");
  await wait(p, 300);
  await avMovie(p);
  await clickText(p, "ลบไฟล์เดิมหลังตรวจผ่าน", "[role=radio]");
  await wait(p, 200);
  await clickText(p, "รวมเข้าไฟล์หนัง");
  await wait(p, 400);
  const d1 = await text(p, ".dlg");
  check(
    "83 ปิดการตรวจไฟล์ใหม่ไว้ หน้าต่างยืนยันบอกว่าไฟล์เดิมไปโฟลเดอร์ไฟล์เดิม ไม่ลงถังขยะ",
    !!d1 && d1.includes("ปิดการตรวจไฟล์ใหม่") && d1.includes("โฟลเดอร์ไฟล์เดิม") && !d1.includes("ถังขยะของ Windows"),
    d1,
  );
  await clickText(p, "ถัดไป");
  await wait(p, 300);
  const d2 = await text(p, ".dlg");
  check(
    "83 ขั้นที่ 2 บอกว่าย้ายไปโฟลเดอร์ไฟล์เดิม ไม่บอกว่ากู้จากถังขยะได้",
    !!d2 && d2.includes("ย้ายไฟล์เดิม") && !d2.includes("ถังขยะ"),
    d2,
  );
  await clickText(p, "ย้อนกลับ");
  await wait(p, 200);
  await clickText(p, "ยกเลิก");
  await wait(p, 200);
};
T[85] = async (p, check) => {
  await avMovie(p);
  await avDrop(p, "D:\\หนัง\\ดาวเหนือ (2023).th.srt");
  await wait(p, 800);
  await click(p, "[data-mode=pair]");
  await wait(p, 300);
  await over(
    p,
    "pair_set",
    `window.__pairs = (window.__pairs ?? 0) + 1; await new Promise((ok) => setTimeout(ok, 1500)); return (await window.__TAURI_INTERNALS__.invoke("get_library")).movies[0];`,
  );
  await click(p, "[data-pair-save]");
  await wait(p, 150);
  await click(p, "[data-pair-save]");
  await wait(p, 150);
  const r = await p.evaluate(() => {
    const b = document.querySelector("[data-pair-save]");
    return { txt: b.innerText.trim(), dis: b.getAttribute("aria-disabled"), n: window.__pairs };
  });
  check(
    "85 กดจับคู่แล้วปุ่มขึ้นว่ากำลังจับคู่ กดซ้ำไม่บันทึกซ้ำ",
    r.txt === "กำลังจับคู่…" && r.dis === "true" && r.n === 1,
    JSON.stringify(r),
  );
  await wait(p, 1700);
  const done = await p.evaluate(() => ({
    txt: document.querySelector("[data-pair-save]").innerText.trim(),
    ok: !!document.querySelector("[data-paired-ok]"),
  }));
  check("85 บันทึกเสร็จปุ่มกลับเป็นจับคู่ไว้กับหนังเรื่องนี้ การ์ดผลขึ้น", done.txt === "จับคู่ไว้กับหนังเรื่องนี้" && done.ok, JSON.stringify(done));
};
T[86] = async (p, check) => {
  await avMovie(p);
  await over(
    p,
    "merge_add_file",
    `const r = await window.__fxOverBase.merge_add_file(a); const idx = String(a.path).replace(/\\.sub$/i, ".idx"); return { ...r, path: idx, name: idx.split("\\\\").pop(), ext: "idx", tracks: r.tracks.map((t) => ({ ...t, src: idx, codec: "dvd_subtitle" })) };`,
  );
  const rows = () => p.evaluate(() => document.querySelectorAll("[data-trk]").length);
  const n0 = await rows();
  await avDrop(p, "D:\\หนัง\\ซับดีวีดี.sub");
  await wait(p, 800);
  const n1 = await rows();
  await avDrop(p, "D:\\หนัง\\ซับดีวีดี.sub");
  await wait(p, 800);
  const n2 = await rows();
  const t = await toastText(p);
  check(
    "86 ลากซับ .sub เดิมซ้ำ ไม่ได้สองแถว ขึ้นแถบว่าเพิ่มไว้แล้ว",
    n1 === n0 + 1 && n2 === n1 && t.includes("เพิ่มไว้แล้ว"),
    `${n0} → ${n1} → ${n2} ${t}`,
  );
  const src = await SRC("src/pages/av/useAvFiles.ts");
  check(
    "86 งานเพิ่มไฟล์ไม่ทับสถานะกำลังอ่านไฟล์หนัง",
    src.includes(`setLoading((l) => (l === "movie" ? l : "add"))`) &&
      src.includes(`setLoading((l) => (l === "add" ? null : l))`),
  );
};
T[95] = async (p, check) => {
  await avMovie(p);
  await click(p, "[data-mode=extract]");
  await wait(p, 300);
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-trk]")].find((r) => /AC-3|TrueHD|AAC|เสียง/.test(r.innerText))?.click(),
  );
  await wait(p, 400);
  const r = await p.evaluate(() => {
    const d = document.querySelector(".avdetail");
    if (!d) return null;
    const delay = d.querySelector("[data-find-delay]"),
      name = d.querySelector("input[aria-label='ชื่อแทร็ก']"),
      main = d.querySelector("[data-main-panel]");
    return {
      delay: delay ? [delay.getAttribute("aria-disabled"), delay.title] : null,
      name: name?.readOnly,
      main: main?.className,
    };
  });
  check(
    "95 วิธีแยก ส่วนตั้งค่าแทร็กล็อกช่องพร้อมเหตุผลเดียวกับแถว",
    r === null ||
      (r.name === true &&
        (!r.delay || (r.delay[0] === "true" && r.delay[1].includes("ตอนแยก"))) &&
        (!r.main || r.main.includes("off"))),
    JSON.stringify(r),
  );
  await click(p, "[data-mode=merge]");
  await wait(p, 300);
  const back = await p.evaluate(() => document.querySelector(".avdetail input[aria-label='ชื่อแทร็ก']")?.readOnly);
  check("95 กลับวิธีรวม ช่องแก้ได้เหมือนเดิม", back === false, back);
};

export { linkTable, SRC, toastText, avMovie, avDrop };
