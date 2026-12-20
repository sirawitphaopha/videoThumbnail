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
  if (!queue.length || !isTauri()) {
    queue.length = 0;
    return;
  }
  const rows = queue.splice(0, 200);
  // เรียก invoke ตรง ไม่ผ่าน call ไม่งั้นคำสั่งบันทึกที่พังจะวนกลับมาจดตัวเอง
  invoke("actlog_ui", { rows }).catch(() => {
    /* บันทึกไม่ได้ก็ปล่อยผ่าน งานหลักต้องไม่ล้ม */
  });
  // เหลือเกิน 200 แถว นัดส่งส่วนที่เหลือต่อ เดิมรอจนมีบันทึกใหม่ (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 16)
  if (queue.length) timer = window.setTimeout(flush, 1000);
};

/** ของที่ส่งเข้า console.error เป็นข้อความ · แปลงไม่ได้ (อ้างตัวเองวนกลับ BigInt) ใช้ String แทน ไม่ให้ตัวจดบันทึกพังซ้อน (ข้อ 16) */
export function errText(x: unknown): string {
  if (x instanceof Error) return x.stack ?? x.message;
  if (typeof x === "string") return x;
  try {
    return JSON.stringify(x) ?? String(x);
  } catch {
    try {
      return String(x);
    } catch {
      return "[แปลงเป็นข้อความไม่ได้]";
    }
  }
}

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
  uiLog("ผิดพลาด", `คำสั่ง ${cmd}`, errText(err));
}

const label = (el: Element) => {
  const a =
    el.getAttribute("aria-label") ||
    el.getAttribute("title") ||
    (el as HTMLElement).innerText ||
    el.getAttribute("value") ||
    "";
  return a.replace(/\s+/g, " ").trim().slice(0, 80);
};

let installed = false;
/** ติดตั้งครั้งเดียวตอนเปิดโปรแกรม (main.tsx) */
export function installUiLog() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  document.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest?.(
        "button, a, [role=button], [role=tab], [role=menuitem], [role=option], input[type=checkbox], input[type=radio], summary",
      );
      if (!el) return;
      const name = label(el) || el.tagName.toLowerCase();
      const data = [...el.attributes].find((x) => x.name.startsWith("data-") && x.name !== "data-on")?.name ?? "";
      uiLog("กด", name, [page && `หน้า ${page}`, data].filter(Boolean).join(" "));
    },
    true,
  );
  window.addEventListener("error", (e) =>
    uiLog(
      "ผิดพลาด",
      "หน้าจอ " + (e.message || "ไม่ทราบข้อความ"),
      `${e.filename ?? ""}:${e.lineno ?? ""}:${e.colno ?? ""} ${e.error?.stack ?? ""}`,
    ),
  );
  window.addEventListener("unhandledrejection", (e) =>
    uiLog("ผิดพลาด", "งานที่ไม่ได้ดักผิดพลาด", String((e.reason as Error)?.stack ?? e.reason)),
  );
  const orig = console.error.bind(console);
  console.error = (...a: unknown[]) => {
    try {
      uiLog("ผิดพลาด", "console.error", a.map(errText).join(" ").slice(0, 600));
    } catch {
      /* จดไม่ได้ก็ยังพิมพ์ข้อความเดิม */
    }
    orig(...a);
  };
  window.addEventListener("beforeunload", flush);
}
