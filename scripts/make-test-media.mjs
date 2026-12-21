// สร้างไฟล์หนังและรูปทดสอบของโปรแกรมชั้นหนังด้วย ffmpeg
// ใช้: node scripts/make-test-media.mjs
// ผลอยู่ที่ test-media/สร้าง/หนัง และ test-media/สร้าง/รูป (ไม่ขึ้น git)
// เรียก ffmpeg ด้วยรายการอาร์กิวเมนต์ตรง ๆ ไม่ผ่านเชลล์ กันเครื่องหมาย \ กับเครื่องหมายคำพูดเพี้ยน
// 🔴 สคริปต์นี้ใช้ -y (เขียนทับไม่ถาม) ได้เพราะเป็นไฟล์ทดสอบที่สร้างใหม่ได้ · ในโปรแกรมห้ามใช้ -y ต้องใช้ -n (TECH-REVIEW ข้อ 3)
// แบ่งเป็นส่วนในโฟลเดอร์ make-test-media/ (BUGS ข้อ 936) part-1 · part-2 · part-3
import {
  IMG,
  MOV,
  OUT,
  SRC,
  copyFileSync,
  existsSync,
  join,
  mkdirSync,
  readFileSync,
  root,
  spawnSync,
  writeFileSync,
} from "./make-test-media/part-1.mjs";
import "./make-test-media/part-3.mjs";

// ซับรูปเทส OCR ภาษาไทยที่รู้คำตอบแน่นอน (แผน OCR ขั้น 0 · BUGS ข้อ 143) ข้อความแคลร์แต่งเองใน test-media/src/ocr · ยังไม่มีซับรูปไทยจริง
// ASS เป็น PGS 1920×1080 ด้วย SeConv ที่แนบมา · ไทยย่อเป็น VobSub 720×480 ด้วย BDSup2Sub++ แบบซับ DVD ความละเอียดต่ำที่พี่กันห่วง (⑨)
// คำตอบเขียนคู่กันเป็น .truth.txt บรรทัดละภาพตามลำดับเวลา ภาพเดียวกันที่มีซับบนจอ บรรทัดบนจออยู่ก่อน ขึ้นบรรทัดใหม่ในภาพเขียนเป็น ¶ ตัวเอียงเขียนแท็ก i
// แบบเดียวกับคำตอบของซับ ACCA (D:\dev\tmp\ocr-test\truth\truth.txt)
{
  const SEC = join(root, "src-tauri", "tools", "seconv", "seconv.exe");
  const BDS = join(root, "src-tauri", "tools", "bdsup2sub", "bdsup2sub++.exe");
  const OCR = join(OUT, "ocr");
  mkdirSync(OCR, { recursive: true });
  const toMs = (t) => {
    const [h, m, s] = t.split(":");
    return Math.round((+h * 3600 + +m * 60 + +s) * 1000);
  };
  // ญี่ปุ่นใช้ซับ VobSub ของ Shin Godzilla แทน มีทั้งแนวนอนและแนวตั้ง (พี่กันสั่ง 16 พ.ย. 2569 "เอาซับญี่ปุ่นที่แต่งเองออก ใช้ของ godzilla")
  for (const name of ["th"]) {
    const src = join(SRC, "ocr", `${name}.ass`);
    const ev = readFileSync(src, "utf8")
      .split(/\r?\n/)
      .filter((l) => l.startsWith("Dialogue:"))
      .map((l) => {
        const p = l.slice(9).split(",");
        const text = p.slice(9).join(",");
        const t = text
          .replace(/\{\\i1\}/g, "<i>")
          .replace(/\{\\i0\}/g, "</i>")
          .replace(/\{[^}]*\}/g, "")
          .replace(/\\N/g, "¶");
        return { start: toMs(p[1].trim()), style: p[3].trim(), t };
      });
    // ภาพเดียวกันคือบรรทัดที่เริ่มเวลาเดียวกัน ป้ายบนจอ (สไตล์ Sign) ขึ้นก่อนบทพูด
    const groups = new Map();
    for (const e of ev) {
      if (!groups.has(e.start)) groups.set(e.start, []);
      groups.get(e.start).push(e);
    }
    const truth = [...groups.keys()]
      .sort((a, b) => a - b)
      .map((k) =>
        groups
          .get(k)
          .sort((a, b) => (b.style === "Sign") - (a.style === "Sign"))
          .map((e) => e.t)
          .join("¶"),
      );
    writeFileSync(join(OCR, `${name}.truth.txt`), truth.join("\n") + "\n");
    if (!existsSync(SEC)) {
      console.log("ไม่มี SeConv รัน scripts/fetch-tools.ps1 ก่อน");
      process.exitCode = 1;
      continue;
    }
    const r = spawnSync(
      SEC,
      [
        src,
        "bluraysup",
        "--resolution:1920x1080",
        "--fps:23.976",
        `--output-folder:${OCR}`,
        `--output-filename:${name}.sup`,
        "--overwrite",
        "--quiet",
      ],
      { encoding: "utf8" },
    );
    if (r.status !== 0 || !existsSync(join(OCR, `${name}.sup`))) {
      console.log(`พัง  ocr/${name}.sup\n${r.stdout}${r.stderr}`);
      process.exitCode = 1;
      continue;
    }
    console.log(`สร้างแล้ว  ocr/${name}.sup กับ ${name}.truth.txt (${truth.length} ภาพ)`);
  }
  if (existsSync(BDS) && existsSync(join(OCR, "th.sup"))) {
    // BDSup2Sub++ เขียนค่าตั้งลง APPDATA ตั้งไว้ในโฟลเดอร์ทดสอบ ไม่แตะของผู้ใช้ · ต้องส่ง --output ทุกครั้ง ไม่งั้นเปิดหน้าต่างขึ้นจอ
    const cfg = join(OCR, "bdsup2sub-cfg");
    mkdirSync(cfg, { recursive: true });
    const r = spawnSync(BDS, ["--resolution", "480", "--output", join(OCR, "th-480.idx"), join(OCR, "th.sup")], {
      encoding: "utf8",
      env: { ...process.env, APPDATA: cfg },
      windowsHide: true,
    });
    if (r.status !== 0 || !existsSync(join(OCR, "th-480.idx"))) {
      console.log(`พัง  ocr/th-480.idx\n${r.stdout}${r.stderr}`);
      process.exitCode = 1;
    } else {
      copyFileSync(join(OCR, "th.truth.txt"), join(OCR, "th-480.truth.txt"));
      console.log("สร้างแล้ว  ocr/th-480.idx กับ th-480.sub (VobSub 720×480)");
    }
  }
}

// ชุดคลังหนังผู้ใหญ่ (BUGS ข้อ 364.3 ตรวจระบบของ Gemini) · สำเนาหนังทดสอบเล็ก ตั้งชื่อแบบรหัสหนัง ไม่มีเนื้อหาผู้ใหญ่จริง
//   หนังปกติ/ กับ หนังปกติ/ผู้ใหญ่/ ใช้ลองโฟลเดอร์หนังผู้ใหญ่ที่อยู่ข้างในโฟลเดอร์หนังปกติ (รายงาน REVIEW-2026-12-12-คลังหนังผู้ใหญ่ ข้อ 1)
//   ผู้ใหญ่แยก/ ใช้ลองตัวแกะรหัส (standard mgs fc2 uncensored) กับไฟล์ข้างเคียงตอนเปลี่ยนชื่อ .srt กับ .th.srt (ข้อ 3)
{
  const JAV = join(OUT, "คลังหนังผู้ใหญ่"),
    seed = join(MOV, "Vorbis Test (2010).mkv");
  if (!existsSync(seed)) {
    console.log("พัง  คลังหนังผู้ใหญ่ ต้องสร้าง หนัง/Vorbis Test (2010).mkv ก่อน");
    process.exitCode = 1;
  } else {
    const reg = join(JAV, "หนังปกติ"),
      nest = join(reg, "ผู้ใหญ่"),
      alone = join(JAV, "ผู้ใหญ่แยก");
    for (const d of [nest, alone]) mkdirSync(d, { recursive: true });
    copyFileSync(seed, join(reg, "Normal Movie (2020).mkv"));
    copyFileSync(seed, join(nest, "SSIS-001.mkv"));
    for (const n of ["ABP-123 ซับไทย", "FC2-PPV-1234567", "HEYZO-0123"]) copyFileSync(seed, join(alone, `${n}.mkv`));
    writeFileSync(join(alone, "ABP-123 ซับไทย.srt"), "1\n00:00:01,000 --> 00:00:02,000\ntest\n");
    writeFileSync(join(alone, "ABP-123 ซับไทย.th.srt"), "1\n00:00:01,000 --> 00:00:02,000\nทดสอบ\n");
    console.log("สร้างแล้ว  คลังหนังผู้ใหญ่ 5 เรื่อง ซับ 2 ไฟล์");
    // ชุดปกหนังผู้ใหญ่ (BUGS ข้อ 375) รหัสจริงที่ FANZA มีปกให้ดึง ใช้ลองดึงข้อมูลแล้วได้ปก ครอป จับคู่ ปกสองแบบ เลขค่าย ป้ายไม่เซ็นเซอร์
    //   CAWB-040 เคยได้เรื่องผิดจาก r18.dev (ข้อ 370.7) · SNOS-331 ปกดีวีดีกับปกดาวน์โหลดต่างกัน (ข้อ 374.1) · START-608 REBD-1086 ค่ายมีเลขค่าย (ข้อ 373.1) · SSIS-001-UC ป้ายไม่เซ็นเซอร์ (ข้อ 374)
    const cov = join(JAV, "ชุดปก");
    mkdirSync(cov, { recursive: true });
    for (const n of ["CAWB-040", "SNOS-331", "START-608", "REBD-1086", "SSIS-001-UC"])
      copyFileSync(seed, join(cov, `${n}.mkv`));
    console.log("สร้างแล้ว  คลังหนังผู้ใหญ่/ชุดปก 5 เรื่อง");
    // ตัวอย่าง 15 เรื่อง (BUGS ข้อ 383 พี่กันสั่ง "เธอสร้างไฟล์ตัวอย่างหนังผู้ใหญ่สัก 15 เรื่องที่ในคลังภาพดาวโหลด เเล้วให้ตัวเทสนี้มันขึ้นตลอด")
    //   รหัสจากรูปปกในโฟลเดอร์ดาวน์โหลดของพี่กัน เลือกให้ครบทุกแบบ ปกดีวีดีต่างจากปกดาวน์โหลด (CAWB-040 SNOS-331 SDMF-055) เลขค่าย (START REBD MBDD ABF NHDTC)
    //   ปก VR ไม่มีสัน (DSVR-2036) สันกล่องแปลก (JUR-926 HUNTC-701 DVAJ-762 CAWB-073) ป้ายไม่เซ็นเซอร์ (IPZZ-942-UC) · ตั้งโฟลเดอร์นี้ใน adultFolders ค้างไว้ให้ขึ้นตลอด
    const s15 = join(JAV, "ตัวอย่าง15");
    mkdirSync(s15, { recursive: true });
    for (const n of [
      "CAWB-040",
      "CAWB-073",
      "SNOS-331",
      "START-608",
      "REBD-1086",
      "MBDD-2202",
      "ABF-387",
      "DSVR-2036",
      "SDMF-055",
      "JUR-926",
      "MIDA-882",
      "IPZZ-942-UC",
      "HUNTC-701",
      "DVAJ-762",
      "NHDTC-272",
    ])
      copyFileSync(seed, join(s15, `${n}.mkv`));
    console.log("สร้างแล้ว  คลังหนังผู้ใหญ่/ตัวอย่าง15 15 เรื่อง");
  }
}

// ไฟล์ของพี่กัน
const fromGun = join(root, "test-media", "จากพี่กัน");
// รูป HEIC จาก iPhone · IMG_4149 อยู่เครื่อง รพ. · IMG_6960 อยู่เครื่องบ้าน (13 ธ.ค. 2569) · เทสใช้รูปแรกที่มี
for (const n of ["IMG_4149.HEIC", "IMG_6960.HEIC"])
  if (existsSync(join(fromGun, n))) copyFileSync(join(fromGun, n), join(IMG, n));
console.log(process.exitCode ? "\nมีไฟล์ที่สร้างไม่สำเร็จ" : "\nสร้างครบทุกไฟล์");
