/* คู่มือ MediaInfo หาคำอธิบายของแต่ละช่อง และส่งคำขอเปิดหน้าคู่มือตรงหัวข้อ (BUGS ข้อ 1038.2) */
import { useEffect, useState, useSyncExternalStore } from "react";

/** k ชื่อบนจอ · w ความหมาย · v ค่าที่เจอบ่อยกับความหมาย · t คำแนะนำ · d ค่าตั้งต้นของตัวเข้ารหัส */
export type WikiItem = { k: string; w: string; v?: [string, string][]; t?: string; d?: string };
export type WikiGroup = { id: string; label: string; intro: string; items: WikiItem[] };

let kept: WikiGroup[] | null = null;
/** เนื้อหาทุกหมวด · null ระหว่างโหลดครั้งแรก */
export function useWiki(): WikiGroup[] | null {
  const [groups, set] = useState(kept);
  useEffect(() => {
    if (kept) return;
    let live = true;
    void import("./data").then((m) => {
      kept = m.GROUPS;
      if (live) set(m.GROUPS);
    });
    return () => {
      live = false;
    };
  }, []);
  return groups;
}

/** ชื่อช่องเดียวกันอยู่ได้หลายหมวด (Format ของทั้งไฟล์กับของแทร็ก) หาในหมวดของแทร็กนั้นก่อน */
const ORDER: Record<string, string[]> = {
  general: ["file", "common", "title", "people", "dates"],
  video: ["video", "color", "common"],
  audio: ["audio", "common"],
  text: ["text", "common", "video"],
  image: ["other", "video", "color", "common"],
};
export function findItem(groups: WikiGroup[], kind: string, k: string): { group: WikiGroup; item: WikiItem } | null {
  const first = ORDER[kind] ?? ["other", "common"];
  const rank = (g: WikiGroup) => (first.includes(g.id) ? first.indexOf(g.id) : first.length);
  const list = groups.filter((g) => !g.id.startsWith("x26")).sort((a, b) => rank(a) - rank(b));
  for (const group of list) {
    const item = group.items.find((x) => x.k === k);
    if (item) return { group, item };
  }
  return null;
}

/** ค่าในบรรทัด Encoding settings แยกทีละตัว · x265 เขียน no-sao แทน sao=0 */
export function splitSettings(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of text.split(" / ")) {
    const [k, ...v] = part.trim().split("=");
    if (!k) continue;
    if (v.length) out[k] = v.join("=");
    else if (k.startsWith("no-")) out[k.slice(3)] = "ปิด";
    else out[k] = "เปิด";
  }
  return out;
}
/** หมวดของตัวเข้ารหัสที่เขียนบรรทัด Encoding settings */
export const encoderGroup = (library: string) =>
  /^x265/i.test(library) ? "x265" : /^x264/i.test(library) ? "x264" : null;

/** คำขอเปิดคู่มือ · now ค่าของไฟล์ที่เปิดอยู่ ขึ้นเป็นป้ายข้างหัวข้อ · n เลขคำขอ กดหัวข้อเดิมซ้ำก็เลื่อนไปหา */
export type WikiAsk = { group: string; k: string | null; now: Record<string, string>; file: string; n: number };
let ask: WikiAsk | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export function askWiki(a: Omit<WikiAsk, "n">) {
  ask = { ...a, n: (ask?.n ?? 0) + 1 };
  emit();
}
/** เลิกเทียบกับไฟล์ */
export function dropWikiFile() {
  if (ask) ask = { ...ask, now: {}, file: "" };
  emit();
}
export const useWikiAsk = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ask,
  );
