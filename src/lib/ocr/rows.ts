/* บรรทัดของงาน OCR เปิดซับรูป ตั้งค่า แก้ข้อความ คำที่จำไว้ ชื่อเขียนสองแบบ
   แยกจาก ocrJob.ts ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { ocrApi, type OcrCfg, type OcrReason, type OcrSource } from "../api";
import { keepNow, takeKept } from "./keep";
import { CFG_KEY, PROMPT_KEY, type OcrRow, j, patchRow, set } from "./state";

// ---------------------------------------------------------------- เปิดซับรูป

function rowsOf(src: OcrSource): OcrRow[] {
  return src.items.map((item) => ({
    item,
    state: "wait",
    text: "",
    line: null,
    edited: false,
    names: [],
    ok: false,
    error: null,
  }));
}

/** เปิดซับรูป (ไฟล์ .sup .idx .xml หรือแทร็กในหนัง ff) · งานเดิมที่ยังอ่านอยู่ต้องหยุดก่อน */
export async function openSource(path: string, ff = 0) {
  if (j.running) throw new Error("กำลังอ่านอยู่ หยุดก่อนแล้วค่อยเปิดไฟล์ใหม่");
  // งานของซับเดิมเก็บก่อนล้าง
  keepNow();
  set({
    path,
    ff,
    kind: null,
    rows: [],
    total: 0,
    broken: 0,
    cut: false,
    restored: null,
    opening: true,
    openPercent: 0,
    openError: null,
    runDone: 0,
    runIds: [],
    elapsedMs: 0,
    startedAt: null,
    current: null,
    error: null,
  });
  try {
    const src = await ocrApi.source(path, ff);
    if (j.path !== path || j.ff !== ff) return;
    const fresh = rowsOf(src);
    const kept = await takeKept(path, ff, fresh);
    if (j.path !== path || j.ff !== ff) return;
    const rows = kept?.rows ?? fresh;
    set({
      kind: src.kind,
      rows,
      total: fresh.length,
      broken: src.broken ?? 0,
      cut: src.cut ?? false,
      restored: kept && { n: rows.filter((r) => r.state === "done").length, at: kept.at },
      opening: false,
      openPercent: 100,
    });
    if (kept) void refreshNames();
  } catch (e) {
    if (j.path === path && j.ff === ff) set({ opening: false, openError: String(e) });
  }
}

// ---------------------------------------------------------------- ค่าตั้ง

export function setOcrCfg(patch: Partial<OcrCfg>) {
  const cfg = { ...j.cfg, ...patch };
  try {
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  } catch {
    /* จำไม่ได้ก็ใช้ค่านี้ไปก่อน */
  }
  set({ cfg });
}
export function setPromptUnknown(on: boolean) {
  try {
    localStorage.setItem(PROMPT_KEY, on ? "1" : "0");
  } catch {
    /* จำไม่ได้ก็ใช้ค่านี้ไปก่อน */
  }
  set({ promptUnknown: on });
}

// ---------------------------------------------------------------- แก้ข้อความ

export function setRowText(i: number, text: string) {
  if (!j.rows[i]) return;
  // พิมพ์เองในบรรทัดที่ยังไม่อ่านหรืออ่านพลาด นับว่าบรรทัดนี้มีข้อความแล้ว อ่านต่อที่เหลือไม่ทับ แบบ importRowText
  // บรรทัดที่กำลังอ่านอยู่ไม่เปลี่ยนสถานะ (AUDIT 2026-12-12 ข้อ 68 · เดิมตั้งแค่ป้ายแก้เองแล้วที่ไม่มีใครเช็ก ผลอ่านใหม่ทับข้อความที่พิมพ์)
  const st = j.rows[i].state;
  patchRow(
    i,
    st === "wait" || st === "fail" ? { text, edited: true, state: "done", error: null } : { text, edited: true },
  );
  namesSoon();
}
/** คิดชื่อเขียนสองแบบใหม่หลังผู้ใช้หยุดพิมพ์ครึ่งวินาที · เดิมคิดแค่ตอนจบรอบอ่าน แก้แล้วป้ายไม่เปลี่ยน (ผู้ช่วยตรวจทาน U8) */
let namesTimer: ReturnType<typeof setTimeout> | null = null;
function namesSoon() {
  if (j.running) return;
  if (namesTimer) clearTimeout(namesTimer);
  namesTimer = setTimeout(() => {
    namesTimer = null;
    void refreshNames();
  }, 500);
}
/** ข้อความที่นำจากไฟล์ซับ นับว่าบรรทัดนี้มีข้อความแล้ว (ขึ้นบนจอ ส่งออกได้ เริ่มอ่านหรืออ่านต่อที่เหลือไม่ทับ) · อ่านใหม่เฉพาะที่เลือกยังทับได้
 *  เดิมตั้งแค่ข้อความ บรรทัดที่ยังไม่อ่านไม่แสดง ส่งออกไม่ได้ และกดเริ่มอ่านแล้วถูกทับหมด (ผู้ช่วยตรวจทาน U3) */
export function importRowText(i: number, text: string) {
  if (!j.rows[i] || j.running) return;
  patchRow(i, { text, edited: true, state: "done", error: null });
}
/** ลบบรรทัดออกจากงาน (ภาพไม่ถูกส่งออก) · ระหว่างอ่านลบไม่ได้ เพราะรอบอ่านถือลำดับภาพอยู่ · ตาม DeleteSelectedLines */
export async function removeRows(ids: number[]) {
  if (j.running || !ids.length) return;
  await ocrApi.removeItems(ids);
  set({ rows: j.rows.filter((_, k) => !ids.includes(k)) });
}
/** ใส่ข้อความเดียวกันทุกบรรทัดที่เลือก (เติมจากคลิปบอร์ด Ctrl+Shift+V) · ตาม FillSelectedLinesWithClipboard */
export function fillRows(ids: number[], text: string) {
  for (const k of ids) if (j.rows[k]) patchRow(k, { text, edited: true, state: "done" });
}
/** กดว่าบรรทัดนี้ถูกแล้ว หรือเอาออก */
export function setRowOk(i: number, ok: boolean) {
  if (j.rows[i]) patchRow(i, { ok });
}
/** เหตุที่สงสัยของบรรทัด รวมชื่อสองแบบ · กดถูกแล้วไม่มีเหตุ */
export function rowReasons(r: OcrRow): OcrReason[] {
  if (r.ok || !r.line) return [];
  // คำที่ไม่รู้จักที่ผู้ใช้แก้ออกจากข้อความแล้วไม่นับ · เหตุที่ไม่เหลือคำไม่นับ (ผู้ช่วยตรวจทาน U8 · เดิมแก้แล้วป้ายยังติด)
  const own = r.line.reasons
    .map((x) => (x.kind === "unknown" ? { ...x, words: x.words.filter((w) => r.text.includes(w)) } : x))
    .filter((x) => x.kind !== "unknown" || x.words.length);
  return [...own, ...r.names];
}
/** ตำแหน่งบนจอของแต่ละบรรทัดที่มีข้อความ ตามกติกาเดียวกับ lines_of ใน ocrexport.rs
 *  จำนวนบรรทัดไม่เท่าตอนอ่าน (ผู้ใช้แก้) ใช้ตำแหน่งของบรรทัดสุดท้ายทั้งภาพ · ป้ายบนจอ คำเตือน และไฟล์ที่ส่งออกจึงตรงกัน (ผู้ช่วยตรวจทาน T10) */
export function lineAns(r: OcrRow): number[] {
  const ls = r.text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => l.trim());
  const an = r.line?.anLines ?? [r.item.an];
  const ok = (a: number | undefined) => (a != null && a >= 1 && a <= 9 ? a : 2);
  const use = an.length === ls.length || an.length <= 1 ? an : ls.map(() => an[an.length - 1]);
  return ls.map((_, i) => ok(use[i] ?? use[use.length - 1]));
}
/** ส่งปุ่มของหน้าต่างคำที่ไม่รู้จักไปฝั่ง Rust · บันทึกลงไฟล์ไม่ได้ขึ้นกล่องแจ้งบนหน้า OCR ไม่กลืนเงียบ (ผู้ช่วยตรวจทาน R13) */
export async function saveWord(kind: "changeAll" | "skipAll" | "addWord" | "addName", w: string, to?: string) {
  try {
    await ocrApi.word(kind, w, to);
  } catch (e) {
    set({ wordErr: String(e instanceof Error ? e.message : e) });
  }
}
export function clearWordErr() {
  set({ wordErr: null });
}
/** คำที่ผู้ใช้จำแล้ว (เพิ่มชื่อ เพิ่มพจนานุกรม ข้ามทุกที่ เปลี่ยนทุกที่) ไม่นับเป็นคำที่ไม่รู้จักอีกในทุกบรรทัด ไม่ต้องอ่านใหม่ */
export function forgetWord(w: string) {
  set({
    rows: j.rows.map((r) => {
      if (!r.line || !r.line.unknown.includes(w)) return r;
      const reasons = r.line.reasons
        .map((x) => (x.kind === "unknown" ? { ...x, words: x.words.filter((y) => y !== w) } : x))
        .filter((x) => x.kind !== "unknown" || x.words.length);
      return { ...r, line: { ...r.line, unknown: r.line.unknown.filter((y) => y !== w), reasons } };
    }),
  });
}
/** คิดชื่อสองแบบใหม่ทั้งไฟล์ · เรียกหลังอ่านจบรอบและหลังแก้ข้อความ */
export async function refreshNames() {
  if (!j.rows.length) return;
  try {
    const rows0 = j.rows,
      key = `${j.path}|${j.ff}`;
    const names = await ocrApi.names(rows0.map((r) => r.text));
    // ระหว่างรอผล แถวถูกลบหรือเปิดซับอื่น ผลไม่ตรงแถวแล้ว ทิ้ง (ผู้ช่วยตรวจทาน U9)
    if (`${j.path}|${j.ff}` !== key || j.rows.length !== rows0.length) return;
    set({ rows: j.rows.map((r, k) => ({ ...r, names: names[k] ?? [] })) });
  } catch {
    /* ไม่มีผลชื่อก็ไม่เป็นไร */
  }
}
