// พิสูจน์ว่า check-encode-picture.mjs แดงเมื่อหน้าจอพัง (BUGS ข้อ 1074) · ทำพังเฉพาะในหน้าที่เปิดตรวจ ไฟล์จริงไม่ถูกแตะ
// css คือสไตล์ที่เติมท้าย encode.css ของชุดที่รวม · hurt คือสคริปต์ที่ลงในหน้าหลังเข้าหน้า encode ทำให้ผลเหมือนหน้าจอเขียนผิด
// ไม่ผูกกับข้อความในโค้ด หน้าจอเขียนใหม่แล้วยังพิสูจน์ได้ · scene คือฉากที่ต้องจับได้ want คือคำในข้อที่ต้องแดง
import { spawn } from "node:child_process";

/** แก้ค่าที่หน้าจอส่งก่อนถึง Rust จำลอง เหมือนหน้าจอคำนวณหรือส่งผิด */
const bend = (cmd, change) =>
  `{ const was = window.__enc.commands.${cmd}; window.__enc.commands.${cmd} = (a) => { (${change})(a); return was(a); }; }`;
/** ทำบางอย่างกับหน้าทุกครั้งที่หน้าเปลี่ยน */
const always = (run) =>
  `new MutationObserver(() => { ${run} }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "class"] });`;

export const CASES = [
  {
    name: "ขอบที่ส่งไปใช้จุดของจอแทนจุดของภาพ",
    hurt: bend("venc_preview", "({ job }) => { if (job.crop) job.crop.top = Math.round(job.crop.top * 0.4); }"),
    scene: "ตัดขอบ จอ 100%",
    want: "ลากเส้นบน",
  },
  {
    name: "เส้นขอบบนจอเลื่อนจากจุดจริงสี่จุด",
    css: '[data-pic-line="top"] { margin-top: 4px !important; }',
    scene: "ตัดขอบ จอ 125%",
    want: "เส้นทั้งสี่ด้านอยู่ตรงจุดภาพ",
  },
  {
    name: "ลากอยู่ขอภาพใหม่ทุกจุด ไม่รอมือหยุด",
    hurt: "{ const was = window.setTimeout; window.setTimeout = (f, ms, ...a) => was(f, ms === 160 ? 0 : ms, ...a); }",
    scene: "ตัดขอบ จอ 100%",
    want: "ลากอยู่ไม่ขอภาพใหม่ทุกจุด",
  },
  {
    name: "ลดนอยส์ที่เลือกไม่ถึง Rust",
    hurt: bend("venc_preview", '({ job }) => { job.spec.picture.filters.noise.kind = ""; }'),
    scene: "ทุกช่อง",
    want: "ลดนอยส์",
  },
  {
    name: "สีเงาช่องเขียวกับน้ำเงินสลับกัน",
    hurt: bend(
      "venc_preview",
      "({ job }) => { const s = job.spec.picture.filters.color.shadows; [s[1], s[2]] = [s[2], s[1]]; }",
    ),
    scene: "ทุกช่อง",
    want: "เงา",
  },
  {
    name: "คำตอบเก่าที่มาทีหลังทับของใหม่",
    hurt: `{ const was = window.__enc.commands.venc_preview; window.__enc.commands.venc_preview = async (a) => { const r = await was(a); if (window.__enc.previewLate) setTimeout(() => { document.querySelector("[data-pic-after]").src = r.after; }, 0); return r; }; }`,
    scene: "ภาพมาช้าและผิดพลาด",
    want: "ภาพบนจอเป็นของคำขอล่าสุด",
  },
  {
    name: "ระหว่างรอภาพใหม่ ภาพเดิมหายไป",
    css: "[data-pic-stage]:has([data-pic-busy]) [data-pic-after] { width: 0 !important; }",
    scene: "ภาพมาช้าและผิดพลาด",
    want: "ไม่มีเฟรมไหนที่ภาพว่าง",
  },
  {
    name: "เลียนแบบสีด้วยสไตล์แทนภาพจาก Rust",
    css: "[data-pic-after] { filter: grayscale(1) !important; }",
    scene: "ภาพก่อนกับหลัง",
    want: "ไม่ได้เลียนแบบสี",
  },
  {
    name: "กดยกเลิกแล้วค่ายังไปที่คิว",
    hurt: `addEventListener("click", (e) => { if (e.target.closest("[data-pic-cancel]")) window.__TAURI_INTERNALS__.invoke("venc_queue_set", { ids: [window.__enc.queue.items[0].id], crop: { top: 40, bottom: 0, left: 0, right: 0 } }); }, true);`,
    scene: "เปิดปิดหน้าต่าง",
    want: "ปุ่มยกเลิก แล้วไม่ส่งค่า",
  },
  {
    name: "ปิดทั้งหมวดแล้วยังเหลือค่า",
    hurt: `let kept = null; ${bend("venc_preview", "({ job }) => { const f = job.spec.picture.filters; if (f.deband) kept = f.deband; else if (kept) f.deband = kept; }")}`,
    scene: "หมวดและจุดสี",
    want: "หมวดทำความสะอาด ปิดแล้วค่ากลับเป็นเดิม",
  },
  {
    name: "แท็บตัดขอบไม่มีไอคอน",
    css: '[data-pic-tab="crop"] svg { display: none !important; }',
    scene: "หน้าตาปิดหมด สว่าง",
    want: "ไอคอนครบทุกปุ่ม",
  },
  {
    name: "ปุ่มใช้จมใต้แถบอื่น",
    hurt: always(
      `const b = document.querySelector("[data-pic-apply]");
      if (b && !window.__lid) {
        const r = b.getBoundingClientRect();
        window.__lid = document.body.appendChild(document.createElement("div"));
        window.__lid.style.cssText = "position:fixed;z-index:99999;background:#8888;left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px";
      }`,
    ),
    scene: "หน้าตาปิดหมด สว่าง",
    want: "กดถึงทุกปุ่ม",
  },
  {
    name: "ปุ่มสลับซับทำให้ซับที่เลือกหายตอนกดใช้",
    hurt: bend("venc_queue_set", "(a) => { if (a.burn) a.burn = null; }").replace(
      "return was(a)",
      "window.__enc.calls.at(-1).args = a; return was(a)",
    ),
    scene: "ซับ",
    want: "ซับที่เลือกไว้ยังไปที่คิว",
  },
  {
    name: "ไฟล์ขอบดำไม่ขึ้นป้าย",
    hurt: always(`document.querySelector('[data-enc-found="crop"]')?.remove()`),
    scene: "หาให้แล้วบอก",
    want: "ขึ้นป้ายบอกว่าเจอขอบ",
  },
];

const run = (i) =>
  new Promise((done) => {
    const args = ["scripts/check-encode-picture.mjs", `--case=${i}`, `--only=${CASES[i].scene}`],
      child = spawn(process.execPath, args, { windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", () => done({ red: out.split("\n").filter((l) => l.startsWith("✗")), out }));
  });

/** คืนจำนวนแบบที่ตัวตรวจจับไม่ได้ */
export async function redAll() {
  const queue = CASES.map((_, i) => i);
  let missed = 0;
  const worker = async () => {
    while (queue.length) {
      const i = queue.shift(),
        { name, want } = CASES[i],
        { red, out } = await run(i),
        ok = red.some((l) => l.includes(want));
      if (!ok) missed++;
      const said = red[0] ?? out.trim().split("\n").at(-1) ?? "";
      console.log(
        `${ok ? "✓" : "✗"} ${name} · แดง ${red.length} ข้อ${ok ? "" : ` ไม่มีข้อที่คาด "${want}" ได้ ${said.slice(0, 200)}`}`,
      );
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(
    missed
      ? `\nตัวตรวจจับไม่ได้ ${missed} จาก ${CASES.length} แบบ`
      : `\nทำพัง ${CASES.length} แบบ แดงครบทุกแบบ ไม่ได้แตะไฟล์จริง`,
  );
  return missed;
}
