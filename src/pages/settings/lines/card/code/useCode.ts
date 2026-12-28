/* เนื้อไฟล์ที่เปิดอ่าน แกะจากก้อนโค้ดที่แนบมากับโปรแกรม โหมดพัฒนาอ่านไฟล์ในเครื่อง (scripts/lib/code-bundle.mjs · BUGS ข้อ 1225.7) */
import { useEffect, useState } from "react";
import type { Card } from "../cardData";

export const isImage = (c: Card) => /\.(png|jpe?g|webp|ico|svg)$/i.test(c.name);
export const extOf = (c: Card) => c.name.slice(c.name.lastIndexOf(".") + 1);
const urlOf = (p: string) => `/code/${p.split("/").map(encodeURIComponent).join("/")}`;
export const imageUrl = (c: Card) => urlOf(c.p);

/** เปิดไม่ได้เพราะอะไร ว่างคือเปิดได้ · โหมดพัฒนาเปิดไฟล์ที่ยังไม่ commit ได้ด้วย */
export function closedWhy(c: Card): string {
  if (c.p.endsWith(".md")) return "เอกสารยังเปิดอ่านในกล่องนี้ไม่ได้ ตอนนี้อ่านได้เฉพาะโค้ด";
  if (c.open || import.meta.env.DEV) return "";
  return "ไฟล์นี้ไม่ได้แนบมากับโปรแกรม เพราะใหญ่เกินไปหรือยังไม่ได้ commit ตอนสร้างตัวติดตั้ง";
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`หาโค้ดของไฟล์นี้ไม่เจอ รหัส ${res.status}`);
  return res;
}
/** ก้อนที่แกะแล้วเก็บไว้ไม่กี่ก้อน ไล่อ่านไฟล์ในโฟลเดอร์เดียวกันจึงไม่ต้องแกะซ้ำ และแรมไม่บวม */
const KEPT = 4,
  packs = new Map<number, Promise<Record<string, string>>>();
function packAt(n: number) {
  const had = packs.get(n);
  if (had) return had;
  // ก้อนที่ไม่มีจริง Tauri ตอบหน้าแรกของโปรแกรมมาแทน แปลงไม่ได้จึงบอกเป็นประโยค
  const got = get(`/code/${n}.json`)
    .then((r) => r.json() as Promise<Record<string, string>>)
    .catch(() => Promise.reject(new Error("อ่านโค้ดที่แนบมากับโปรแกรมไม่ได้")));
  // แกะไม่สำเร็จไม่จำไว้ กดเปิดใหม่ได้
  got.catch(() => packs.delete(n));
  if (packs.size >= KEPT) packs.delete(packs.keys().next().value ?? -1);
  packs.set(n, got);
  return got;
}
async function read(p: string, pack: number): Promise<string> {
  const raw = import.meta.env.DEV ? await (await get(`${urlOf(p)}.txt`)).text() : (await packAt(pack))[p];
  if (raw == null) throw new Error("ไม่มีในโค้ดที่แนบมากับโปรแกรม");
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n$/, "");
}

export type Got = { p: string; text: string; err?: string };
/** อ่านครั้งเดียวต่อไฟล์ ช่องโค้ดกับบันทึกในหัวไฟล์ใช้ร่วมกัน สลับแท็บจึงไม่อ่านซ้ำ (BUGS ข้อ 1300) · null คือกำลังเปิด */
export function useCode(c: Card): Got | null {
  const [got, setGot] = useState<Got | null>(null);
  const skip = isImage(c) || !!closedWhy(c);
  useEffect(() => {
    let live = true;
    if (skip) return;
    read(c.p, c.pack)
      .then((text) => live && setGot({ p: c.p, text }))
      .catch((e: unknown) => live && setGot({ p: c.p, text: "", err: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
  }, [c.p, c.pack, skip]);
  return got?.p === c.p ? got : null;
}
