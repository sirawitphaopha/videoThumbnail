/* ข้อผิดพลาดจาก Rust มาได้สองแบบ เป็นก้อน QueueProblem หรือเป็นข้อความ รวมให้เหลือแบบเดียว (BUGS ข้อ 1069) */
import type { QueueProblem } from "../../lib/api";

export function problemOf(e: unknown, title: string): QueueProblem {
  if (e && typeof e === "object" && "title" in e) {
    const p = e as Partial<QueueProblem>;
    return { kind: p.kind ?? "other", title: p.title || title, detail: p.detail ?? [] };
  }
  return { kind: "other", title, detail: [e instanceof Error ? e.message : String(e)] };
}
