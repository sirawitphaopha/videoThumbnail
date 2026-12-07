/* บันทึกการใช้งานฝั่งหน้าจอ (BUGS ข้อ 241.7 พี่กันสั่ง "เอาให้ครบ คือมันสามารถเอาไว้ดู bug ได้")
   จดการกดปุ่ม การเปลี่ยนหน้า คำสั่งที่พัง และข้อผิดพลาดของหน้าจอ ส่งเป็นชุดทุก 1 วินาทีไปคำสั่ง actlog_ui (app/actlog_view.rs)
   ไม่จดสิ่งที่พิมพ์ในช่องกรอก · ชื่อปุ่มเอาจาก aria-label title หรือตัวหนังสือบนปุ่ม ยาวไม่เกิน 80 ตัว */
import { invoke, isTauri } from "@tauri-apps/api/core";

type Row = { kind: "กด" | "หน้า" | "ผิดพลาด"; what: string; detail: string };
const queue: Row[] = [];
let timer = 0;
let page = "";

const flush = () => {
  timer = 0;
  if (!queue.length || !isTauri()) { queue.length = 0; return; }
  const rows = queue.splice(0, 200);
  // เรียก invoke ตรง ไม่ผ่าน call ไม่งั้นคำสั่งบันทึกที่พังจะวนกลับมาจดตัวเอง
  invoke("actlog_ui", { rows }).catch(() => { /* บันทึกไม่ได้ก็ปล่อยผ่าน งานหลักต้องไม่ล้ม */ });
};

export function uiLog(kind: Row["kind"], what: string, detail = "") {
  queue.push({ kind, what: what.slice(0, 120), detail: detail.slice(0, 600) });
  if (queue.length > 400) queue.splice(0, queue.length - 400);
  if (!timer) timer = window.setTimeout(flush, 1000);
}

/** หน้าที่เปิดอยู่ ใช้ประกอบรายละเอียดของการกด */
export function logPage(p: string) {
  if (p === page) return;
  uiLog("หน้า", p, page ? `จาก ${page}` : "");
  page = p;
}

/** คำสั่งฝั่ง Rust ที่พัง เรียกจากตัวเรียกคำสั่งกลาง (api/core.ts) */
export function logCmdFail(cmd: string, err: unknown) {
  if (cmd.startsWith("actlog_")) return;
  uiLog("ผิดพลาด", `คำสั่ง ${cmd}`, String(err));
}

const label = (el: Element) => {
  const a = el.getAttribute("aria-label") || el.getAttribute("title") || (el as HTMLElement).innerText || el.getAttribute("value") || "";
  return a.replace(/\s+/g, " ").trim().slice(0, 80);
};

let installed = false;
/** ติดตั้งครั้งเดียวตอนเปิดโปรแกรม (main.tsx) */
export function installUiLog() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  document.addEventListener("click", (e) => {
    const el = (e.target as Element | null)?.closest?.("button, a, [role=button], [role=tab], [role=menuitem], [role=option], input[type=checkbox], input[type=radio], summary");
    if (!el) return;
    const name = label(el) || el.tagName.toLowerCase();
    const data = [...el.attributes].find((x) => x.name.startsWith("data-") && x.name !== "data-on")?.name ?? "";
    uiLog("กด", name, [page && `หน้า ${page}`, data].filter(Boolean).join(" "));
  }, true);
  window.addEventListener("error", (e) => uiLog("ผิดพลาด", "หน้าจอ " + (e.message || "ไม่ทราบข้อความ"), `${e.filename ?? ""}:${e.lineno ?? ""}:${e.colno ?? ""} ${e.error?.stack ?? ""}`));
  window.addEventListener("unhandledrejection", (e) => uiLog("ผิดพลาด", "งานที่ไม่ได้ดักผิดพลาด", String((e.reason as Error)?.stack ?? e.reason)));
  const orig = console.error.bind(console);
  console.error = (...a: unknown[]) => {
    uiLog("ผิดพลาด", "console.error", a.map((x) => (x instanceof Error ? x.stack ?? x.message : typeof x === "string" ? x : JSON.stringify(x))).join(" ").slice(0, 600));
    orig(...a);
  };
  window.addEventListener("beforeunload", flush);
}
