// sets-5-6 · ส่วนหนึ่งของ check-audit161.mjs แบ่งตามหัวข้อ (BUGS ข้อ 936) ไฟล์หลักนำเข้าตามลำดับ ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, T, click, clickText, mod, nav, over, text, wait } from "./helpers.mjs";
import { SRC, avDrop, avMovie } from "./sets-3-4.mjs";

// ชุด 5 ----------------------------------------------------------------
T[16] = async (p, check) => {
  const r = await mod(
    p,
    "/src/lib/codecAdv.ts",
    `
    const keys = (eng, v) => m.cardsFor("aac", eng, v).map((k) => k.key + (k.eng ? "@" + k.eng.join("/") : ""));
    const tvbr = { mode: "TVBR", tvbr: 109, bitrate: 465 }, cvbr = { mode: "CVBR", bitrate: 96, tvbr: 45 };
    return { ff: keys("ffmpeg", tvbr), fdkT: keys("fdkaac", tvbr), fdkC: keys("fdkaac", cvbr), qaac: keys("qaac", tvbr),
      evFdk: m.engVals("aac", "fdkaac", cvbr).mode, evFdkT: m.engVals("aac", "fdkaac", tvbr).mode, evFf: "mode" in m.engVals("aac", "ffmpeg", tvbr),
      opusSame: JSON.stringify(m.cardsFor("opus", "native", { bitrate: 160 }).map((k) => k.key)) === JSON.stringify(m.cardsFor("opus", "native", m.engVals("opus", "native", { bitrate: 160 })).map((k) => k.key)) };`,
  );
  check(
    "16 AAC ด้วย ffmpeg ชุดค่า TVBR ยังเห็นการ์ดบิตเรต ส่งบิตเรตของชุดถึงตัวแปลง",
    r.ff.includes("bitrate") && !r.evFf,
    JSON.stringify(r.ff),
  );
  check(
    "16 fdkaac ชุด TVBR ใช้ VBR และเห็นการ์ดระดับ VBR · ชุด CVBR ใช้ CBR บิตเรตเดียวกัน",
    r.evFdkT === "VBR" && r.fdkT.some((k) => k.startsWith("vbr")) && r.evFdk === "CBR" && r.fdkC.includes("bitrate"),
    JSON.stringify(r),
  );
  check(
    "16 qaac ชุด TVBR เหมือนเดิม มีการ์ดระดับ TVBR ไม่มีการ์ดบิตเรต",
    r.qaac.some((k) => k.startsWith("tvbr")) && !r.qaac.includes("bitrate") && r.opusSame,
    JSON.stringify(r.qaac),
  );
};
T[90] = async (p, check) => {
  const r = await mod(
    p,
    "/src/lib/codecs.ts",
    `
    const L = (pp) => m.convertLabel({ codec: "mp3", encoder: "native", p: pp, channels: null, bits: null, rate: null });
    return [L({ mode: "ABR", bitrate: 192 }), L({ mode: "CBR", bitrate: 320 }), L({ mode: "VBR", vbrq: 0 })];`,
  );
  check(
    "90 MP3 แบบ ABR ป้ายขึ้น ABR พร้อมบิตเรต ไม่ใช่ V2",
    r[0] === "MP3 ABR 192" && r[1] === "MP3 CBR 320" && r[2] === "MP3 V0",
    JSON.stringify(r),
  );
};
T[93] = async (p, check) => {
  const r = await mod(
    p,
    "/src/components/subviewer/TextView.tsx",
    `return [m.cpsChars("ที่นี่ไม่มีใครรู้"), m.cpsChars("น้ำใจ ไม่เคยเปลี่ยน"), m.cpsChars("Hello world")];`,
  );
  // BUGS ข้อ 162.1 เปลี่ยนเป็นนับแบบ Aegisub สระอำนับรวมกับพยัญชนะด้วย น้ำใจ ไม่เคยเปลี่ยน ได้ 13 (เดิม 14)
  check(
    "93 นับตัวอักษรต่อวินาทีไม่นับสระบนล่าง วรรณยุกต์ และเว้นวรรค",
    r[0] === 9 && r[1] === 13 && r[2] === 10,
    JSON.stringify(r),
  );
  // ตัวดูซับตัวหนังสือยังวาดตารางได้หลังย้ายไป components/subviewer/ (ชุด 6 แบ่งไฟล์)
  await avMovie(p);
  await clickText(p, "ดูซับ");
  await p.waitForSelector("[data-sub-table] tbody tr", { timeout: 6000 });
  const rows = await p.evaluate(() => document.querySelectorAll("[data-sub-table] tbody tr").length);
  check("93 ตัวดูซับตัวหนังสือเปิดจากหน้าเสียงและซับได้ ตารางมีบรรทัด", rows > 0, rows);
  // กดไปที่เจออันถัดไปแล้วพิมพ์คำใหม่ ต้องเริ่มนับและเลือกบรรทัดจากอันแรก (BUGS ข้อ 1295)
  const seen = await p.evaluate(() =>
    [...document.querySelectorAll("[data-sub-table] tbody tr")].map((x) =>
      x.lastElementChild.textContent.toLowerCase(),
    ),
  );
  const rowsOf = (q) => seen.flatMap((x, i) => (x.includes(q) ? [i] : []));
  const [q1, q2] = [...new Set(seen.join("").replace(/\s/g, ""))]
    .filter((x) => /[ก-ฮa-z]/.test(x) && rowsOf(x).length >= 3)
    .sort((a, b) => rowsOf(b)[0] - rowsOf(a)[0]);
  const type = async (q) => {
    await p.click("[data-sub-q]");
    await p.keyboard.press("Control+A");
    await p.keyboard.type(q);
    await wait(p, 250);
  };
  await type(q1);
  await p.keyboard.press("Enter");
  await p.keyboard.press("Enter");
  await wait(p, 150);
  const third = await text(p, "[data-sub-hits]");
  await type(q2);
  const now = await text(p, "[data-sub-hits]"),
    on = await p.evaluate(() => Number(document.querySelector("[data-sub-table] tr.on")?.dataset.i ?? -1));
  check(
    "93 พิมพ์คำค้นใหม่หลังกดถัดไป นับจากอันแรกและเลือกบรรทัดแรกที่เจอ",
    third.includes("อยู่ที่ 3 ") && now.includes("อยู่ที่ 1 ") && on === rowsOf(q2)[0],
    JSON.stringify({ q1, third, q2, now, on, want: rowsOf(q2)[0] }),
  );
};
T[94] = async (p, check) => {
  const r = await mod(
    p,
    "/src/lib/ftypes.tsx",
    `return { dvbName: m.ftName("subtitle", "dvb_subtitle"), dvbBmp: m.isBitmapSub("dvb_subtitle"), dvbConv: m.isImageSub("dvb_subtitle"), xsub: m.isBitmapSub("xsub"), pgs: [m.isBitmapSub("hdmv_pgs_subtitle"), m.isImageSub("hdmv_pgs_subtitle")], srt: m.isBitmapSub("subrip") };`,
  );
  check(
    "94 ซับ DVB กับ XSUB นับเป็นซับรูปของตัวดูซับ ปุ่มแปลงยังเฉพาะชนิดที่เครื่องมือแปลงรองรับ",
    r.dvbName === "DVB" && r.dvbBmp && !r.dvbConv && r.xsub && r.pgs[0] && r.pgs[1] && !r.srt,
    JSON.stringify(r),
  );
  const t = await mod(
    p,
    "/src/pages/av/parts.tsx",
    `return m.rowText({ kind: "subtitle", codec: "dvb_subtitle", profile: null, inMovie: true, frames: 120, src: "", lang: "tha", name: "", channels: null, bitrate: null, bytes: null }, 1).parts.join(" | ");`,
  );
  check(
    "94 แถวซับ DVB บอกว่าเป็นซับทีวีดิจิทัลแบบรูป นับเป็นแพ็กเก็ต",
    t.includes("ซับทีวีดิจิทัลแบบรูป") && t.includes("แพ็กเก็ต") && !t.includes("ตัวหนังสือ"),
    t,
  );
};
T[96] = async (p, check) => {
  await over(
    p,
    "merge_inspect",
    `const r = await window.__fxOverBase.merge_inspect(a); return { ...r, attachments: [...r.attachments, { id: 9, name: "Sarabun-Bold.ttf", mime: "font/ttf", size: 90000 }] };`,
  );
  await avMovie(p);
  const mkv = await p.$("[data-mp4attach]");
  await clickText(p, "MP4");
  await wait(p, 300);
  const w = await text(p, "[data-mp4attach]");
  check(
    "96 เลือก MP4 ตอนหนังมีไฟล์แนบ ขึ้นคำเตือนก่อนรวมว่าไฟล์แนบจะไม่อยู่ในไฟล์ใหม่ MKV ไม่ขึ้น",
    mkv === null && !!w && w.includes("ไฟล์แนบ 1 ไฟล์"),
    w,
  );
  const src = (await SRC("src/pages/av/OtherRows.tsx")) + (await SRC("src/pages/av/PosterCard.tsx"));
  check(
    "96 แถวไฟล์แนบกับคำใต้การ์ดโปสเตอร์ตอน MP4 บอกว่าไม่ติดไป",
    src.includes("MP4 เก็บไฟล์แนบไม่ได้ ไฟล์นี้จะไม่ติดไป") && src.includes("จะไม่ติดไป เพราะ MP4 เก็บไฟล์แนบไม่ได้"),
  );
};
T[97] = async (p, check) => {
  const src = await SRC("src/pages/av/DelayDialog.tsx"),
    rs = await SRC("src-tauri/src/audio/delay.rs");
  const m = /const MARGIN: f64 = ([\d.]+);/.exec(rs);
  check(
    "97 ผลหาไม่เจอบอกว่าค้นได้ไม่เกินบวกลบ 5 วินาที ตรงกับระยะค้นฝั่ง Rust",
    src.includes("ค้นได้ไม่เกินบวกลบ 5 วินาที") && m && Number(m[1]) === 5,
    m?.[1],
  );
};

// ชุด 6 ----------------------------------------------------------------
const SONG = "D:\\เพลง\\เพลงตัวอย่าง.flac";
/** หน้ากราฟเสียงที่จอ 1920 × 1032 หัวกราฟกว้างพอให้ปุ่มเป็นแถว ไม่เป็นดรอปดาวน์ */
const graphOpen = async (p, path) => {
  await p.setViewportSize({ width: 1920, height: 1032 });
  await nav(p, "กราฟเสียง");
  await wait(p, 300);
  await avDrop(p, path);
  await p.waitForSelector("[data-plot]", { timeout: 15000 });
  await wait(p, 800);
};
T[19] = async (p, check) => {
  // แกนเวลาแบบไม้บรรทัด ตำแหน่งอยู่ที่ขีด i ตัวแม่ของ span · ตัววาดรูปต้องวาดเลขทุกตัวที่มีตำแหน่ง
  const n = await mod(
    p,
    "/src/pages/graph/draw.ts",
    `
    const r = document.createElement("div"); r.innerHTML = '<i class="tk" style="left: 25%"><span>0:30</span></i><i class="tk" style="left: 75%"><span>1:30</span></i><i class="tk" style="left: 1%"></i>';
    document.body.append(r); const got = [];
    const g = { fillText: (t, x) => got.push([t, x]), set fillStyle(v) {}, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {} };
    m.drawRuler(g, r, 100, 400, 10); r.remove(); return got;`,
  );
  check(
    "19 รูปกราฟที่บันทึกวาดเลขเวลาใต้กราฟจากตำแหน่งของขีด ครบทุกตัวที่มีเลข",
    n.length === 2 && n[0][0] === "0:30" && n[0][1] === 200 && n[1][1] === 400,
    JSON.stringify(n),
  );
  // หน้าจริง แกนเวลาของรูปคลื่นมีเลขที่ตัววาดอ่านได้
  await graphOpen(p, MOVIE);
  const real = await p.evaluate(
    () =>
      [...document.querySelectorAll(".tk span")].filter(
        (s) => !Number.isNaN(parseFloat(s.style.left || s.parentElement.style.left)),
      ).length,
  );
  check("19 แกนเวลาบนหน้ากราฟจริงมีเลขที่ตัววาดรูปอ่านตำแหน่งได้", real > 2, real);
};
T[20] = async (p, check) => {
  await graphOpen(p, SONG);
  await click(p, "[data-view=loud]");
  await wait(p, 600);
  await clickText(p, "L ซ้าย");
  await wait(p, 600);
  const before = await p.evaluate(() =>
    [...document.querySelectorAll(".loudseg button.on, [data-loudmode] button.on, button.on")]
      .map((b) => b.innerText.trim())
      .find((t) => ["รวมทุกช่อง", "L ซ้าย", "R ขวา", "เทียบซ้ายขวา"].includes(t)),
  );
  await avDrop(p, MOVIE);
  await p.waitForSelector("[data-plot]");
  await wait(p, 1500);
  const after = await p.evaluate(() =>
    [...document.querySelectorAll("button.on")]
      .map((b) => b.innerText.trim())
      .find((t) => ["รวมทุกช่อง", "L ซ้าย", "R ขวา", "เทียบซ้ายขวา"].includes(t)),
  );
  check(
    "20 ดูความดังแบบ L ไว้แล้วเปิดไฟล์อื่น กลับเป็นรวมทุกช่อง",
    before === "L ซ้าย" && after === "รวมทุกช่อง",
    `${before} → ${after}`,
  );
  const src = (await SRC("src/pages/graph/graphPlot.tsx")) + (await SRC("src/pages/graph/plot/plotTools.tsx"));
  check(
    "20 ช่องที่เลือกไม่มีในไฟล์ ใช้รวมทุกช่อง ไม่ส่งช่องที่ไม่มีให้กราฟ",
    src.includes("const loudLive =") &&
      src.includes('loudLive !== "mix"') &&
      !src.includes('view === "loud" && loudMode !== "mix"'),
  );
};
T[99] = async (p, check) => {
  await graphOpen(p, MOVIE);
  await click(p, "[data-view=wave]").catch(() => {});
  await wait(p, 400);
  await clickText(p, "30 วินาที");
  await wait(p, 300);
  await p.evaluate(() =>
    [...document.querySelectorAll("[data-vz], [data-vz] button")]
      .find((b) => b.tagName === "BUTTON" && b.innerText.trim() === "4×")
      ?.click(),
  );
  await wait(p, 300);
  const z0 = await p.evaluate(() => ({
    zoom: [...document.querySelectorAll("button.on")]
      .map((b) => b.innerText.trim())
      .find((t) => ["ทั้งไฟล์", "10 นาที", "4 นาที", "30 วินาที"].includes(t)),
    vz: document.querySelector("button[data-vz].on, [data-vz] button.on")?.innerText.trim(),
  }));
  await avDrop(p, SONG);
  await p.waitForSelector("[data-plot]");
  await wait(p, 1500);
  const z1 = await p.evaluate(() => ({
    zoom: [...document.querySelectorAll("button.on")]
      .map((b) => b.innerText.trim())
      .find((t) => ["ทั้งไฟล์", "10 นาที", "4 นาที", "30 วินาที"].includes(t)),
    vz: document.querySelector("button[data-vz].on, [data-vz] button.on")?.innerText.trim(),
  }));
  check(
    "99 เปิดไฟล์ใหม่ ซูมกลับเป็นทั้งไฟล์ และขยายแนวตั้งกลับเป็น 1 เท่า",
    z0.zoom === "30 วินาที" && z0.vz === "4×" && z1.zoom === "ทั้งไฟล์" && z1.vz === "1×",
    JSON.stringify({ z0, z1 }),
  );
};
T[100] = async (p, check) => {
  await graphOpen(p, MOVIE);
  await click(p, "[data-view=wave]").catch(() => {});
  await wait(p, 400);
  const box = await (await p.$("[data-plot]")).boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height * 0.55);
  await wait(p, 300);
  const t = await p.evaluate(() => document.querySelector(".tip .r")?.innerText ?? "");
  check("100 ชี้รูปคลื่น กล่องค่าบอกว่าเป็นดังเฉลี่ย", t.includes("ดังเฉลี่ย") && /dB/.test(t), t);
};
T[101] = async (p, check) => {
  const gp = await SRC("src/pages/graph/plot/lanesPlot.tsx"),
    dr = await SRC("src/pages/graph/draw.ts"),
    zm = await SRC("src/pages/graph/zoom.tsx"),
    pa = await SRC("src/pages/graph/lanes/vrange.tsx"),
    cm = await SRC("src/pages/graph/common.tsx");
  const vzMin = /VZ_MIN = ([\d.]+)/.exec(zm)?.[1];
  const rtAbove =
    /ช่วงเวลาบนหัวกราฟ[^]*?\*\/\s*export function RangeTime/.test(cm) &&
    !/ช่วงเวลาบนหัวกราฟ[^]*?\*\/\s*\/\*\* ความสูงแถบต่ำสุด/.test(cm);
  const parts101 = [
    gp.includes("// 252 คือหัวกราฟ"),
    !dr.includes("0.25 ถึง 8"),
    !zm.includes("สเกลล็อก 0.25"),
    dr.includes(`${vzMin} ถึง 8`),
    pa.includes("ช่วง 120 dB ได้ 10 เส้น"),
    rtAbove,
  ];
  check(
    "101 คอมเมนต์ตรงค่าจริง 252 ช่วงขยายแนวตั้งตาม VZ_MIN จำนวนเส้นแกนตั้ง และคำอธิบาย RangeTime อยู่เหนือตัวมันเอง",
    parts101.every(Boolean),
    JSON.stringify(parts101),
  );
};
T[102] = async (p, check) => {
  // นับตัววัดขนาดที่สร้างระหว่างเลื่อนเมาส์บนกราฟ ไม่ควรสร้างใหม่ทุกครั้งที่หน้าวาดใหม่
  // นับเฉพาะตัววัดที่เฝ้ากรอบกราฟ (div.plot data-plot) ตามที่ข้อนี้พูดถึง · แคนวาสที่ถูกสร้างใหม่ตอนชี้เป็นอีกเรื่อง
  await p.evaluate(() => {
    const R = window.ResizeObserver;
    window.__roN = 0;
    window.ResizeObserver = class extends R {
      observe(el, o) {
        if (el?.matches?.("[data-plot]")) window.__roN++;
        return super.observe(el, o);
      }
    };
  });
  await graphOpen(p, MOVIE);
  await click(p, "[data-view=wave]").catch(() => {});
  await wait(p, 500);
  const box = await (await p.$("[data-plot]")).boundingBox();
  const n0 = await p.evaluate(() => window.__roN);
  for (let i = 0; i < 20; i++) {
    await p.mouse.move(box.x + 160 + i * 25, box.y + box.height * 0.55);
    await wait(p, 40);
  }
  await wait(p, 300);
  const n1 = await p.evaluate(() => window.__roN);
  check("102 เลื่อนเมาส์บนกราฟ 20 ครั้ง ไม่ติดตัววัดขนาดกรอบกราฟใหม่ทุกครั้งที่หน้าวาดใหม่", n1 - n0 === 0 && n0 >= 1, `${n0} → ${n1}`);
};

export { SONG, graphOpen };
