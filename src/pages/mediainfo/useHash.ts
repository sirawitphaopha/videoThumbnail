/* ค่ากับงานของการ์ดค่า hash คำนวณ หยุด เทียบค่าที่วาง บันทึก .sha256 · แยกจาก FileInfoPage.tsx ตอนจัดบรรทัดแล้วยาวเกินเกณฑ์ (BUGS ข้อ 1048) เนื้อโค้ดยกมาทั้งก้อน */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { useToast } from "../../components/Toasts";
import { api, infoApi, inApp, pickSave, type HashCompare, type Hashes, type Movie } from "../../lib/api/index";
import { useElsewhere } from "../../lib/elsewhere";
import { useLibrary } from "../../lib/library";
import { useSettings } from "../../lib/settings";
import { copyFail } from "./copyFail";
import { miPeek, miPut, miStamp } from "./miKeep";

export const ALGOS: [string, string][] = [
  ["md5", "MD5"],
  ["sha1", "SHA-1"],
  ["sha256", "SHA-256"],
  ["crc32", "CRC32"],
  ["sha512", "SHA-512"],
];

export type HashState = ReturnType<typeof useHash>;
export function useHash(m: Movie) {
  const toast = useToast();
  // ค่า SHA-256 จดลงคลังเฉพาะเรื่องที่อยู่บนชั้นวาง (fileinfo.rs) ไฟล์นอกชั้นวางกับไฟล์เสียงไม่บอกว่าจำไว้ (AUDIT ข้อ 31)
  const { movies } = useLibrary();
  const inLib = movies.some((x) => x.path.toLowerCase() === m.path.toLowerCase());
  // ค่า hash ที่คำนวณไว้ แบบที่ติ๊ก ค่าที่วางเทียบ เริ่มจากที่จำของไฟล์นี้ (BUGS ข้อ 359.5 miKeep.ts) · ไฟล์ถูกแก้หลังจำ การ์ดนี้ถูกสร้างใหม่จากชุดว่าง
  const kept = miPeek(m.path);
  const [algos, setAlgos] = useState<string[]>(() => kept?.hash?.algos ?? ["md5", "sha256", "crc32"]);
  const [h, setH] = useState<Hashes | null>(() => kept?.hash?.h ?? null);
  const [at, setAt] = useState<number | null>(() => kept?.hash?.at ?? null);
  /** ค่า SHA-256 ที่จดไว้ในคลังตอนกดคำนวณ · ไม่ตรงกับที่คิดได้ = ไฟล์ถูกเปลี่ยนหรือเสีย ค่าเดิมไม่ถูกทับ (fileinfo.rs hash_file) */
  const [stored, setStored] = useState<string | null>(() => kept?.hash?.stored ?? null);
  const [prog, setProg] = useState<{ done: number; total: number } | null>(null);
  const [paste, setPasteS] = useState(() => kept?.paste ?? "");
  const setPaste = (v: string) => {
    setPasteS(v);
    miPut(m.path, { paste: v });
  };
  /** ผลเทียบของค่า hash ชุดไหน · ค่าที่วางว่างหรือคำนวณใหม่แล้ว ผลเก่าไม่ขึ้น */
  const [cmpOf, setCmpOf] = useState<{ h: Hashes; c: HashCompare | null } | null>(null);
  const cmp = cmpOf && cmpOf.h === h && paste.trim() ? cmpOf.c : null;
  /** หน้านี้เป็นคนกดคำนวณเอง · ความคืบหน้าของงานที่เริ่มไว้ก่อนเปลี่ยนหน้าไปแสดงในการ์ดเหลืองแทน
      (เดิมรับมาแสดงเป็นงานของหน้านี้ พองานจบหน้านี้ไม่รู้ผล ค้างที่เปอร์เซ็นต์สุดท้าย เจอตอนตรวจภาพ) */
  const mine = useRef(false);
  const [other, setOther] = useState<{ done: number; total: number } | null>(null);
  useEffect(() => {
    if (!inApp) return;
    const off = listen<{ done: number; total: number }>("hash-progress", (e) =>
      (mine.current ? setProg : setOther)(e.payload),
    );
    return () => {
      off.then((f) => f());
    };
  }, []);
  useEffect(() => {
    if (!h || !paste.trim()) return;
    // ผลเทียบของค่าที่วางก่อนหน้าที่มาช้าไม่เขียนทับค่าล่าสุด (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 20)
    let live = true;
    infoApi
      .compare(paste, h)
      .then((c) => {
        if (live) setCmpOf({ h, c });
      })
      .catch(() => {
        if (live) setCmpOf(null);
      });
    return () => {
      live = false;
    };
  }, [paste, h]);
  const running = prog !== null && h === null;
  const elsewhere = useElsewhere(infoApi.hashRunning, running);
  // บันทึกไฟล์ .sha256 (BUGS ข้อ 30 พี่กันเคาะ "เปิดหน้าต่างเลือกที่บันทึก ตั้งค่าได้ว่าถามหรือบันทึกข้างไฟล์")
  // เดิมบันทึกข้างไฟล์หนังเงียบ ๆ มีแค่แถบแจ้งแวบเดียว คนกดไม่รู้ว่าเสร็จและอยู่ไหน กดซ้ำได้ไฟล์ (2) เนื้อเหมือนกัน
  // ปุ่มบอกสถานะ บรรทัดใต้ปุ่มบอกที่อยู่พร้อมปุ่มเปิดโฟลเดอร์ ค่าเดียวกันมีอยู่แล้วไม่สร้างซ้ำ ค่าไม่ตรงถามก่อนสร้างชื่อใหม่
  const { settings } = useSettings();
  const [saveSt, setSaveSt] = useState<"idle" | "saving" | "done">("idle");
  const [saved, setSaved] = useState<{
    path: string;
    status: "saved" | "exists" | "conflict";
    target: string | null;
  } | null>(null);
  // คำนวณใหม่แล้ว ผลบันทึกของค่าเก่าไม่ค้างบนปุ่ม
  const [savedFor, setSavedFor] = useState(h);
  if (savedFor !== h) {
    setSavedFor(h);
    setSaveSt("idle");
    setSaved(null);
  }
  const saveHash = async (newName = false, again: string | null = null) => {
    if (!h?.sha256 || saveSt === "saving") return;
    let target = again;
    // ตัวตรวจส่งที่อยู่แทนการเปิดหน้าต่างเลือกที่บันทึก (หน้าต่างจะเด้งขึ้นจอ) ถือเป็นแบบถามที่บันทึก
    const dry = (window as unknown as { __hashSaveDry?: string }).__hashSaveDry;
    if (!newName && (dry || settings?.hashSaveAsk !== false)) {
      target = dry ?? (await pickSave(`${m.path}.sha256`, "sha256", "ไฟล์ค่า SHA-256"));
      if (!target) return;
    }
    setSaveSt("saving");
    try {
      const r = await infoApi.saveSha256(m.path, h.sha256, target, newName);
      setSaved({ ...r, target });
      setSaveSt(r.status === "conflict" ? "idle" : "done");
    } catch (e) {
      setSaveSt("idle");
      toast({ kind: "bad", title: "บันทึกไฟล์ .sha256 ไม่สำเร็จ", detail: String(e) });
    }
  };
  const reveal = (p: string) =>
    api.revealMovie(p).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
  const start = async () => {
    setH(null);
    setProg({ done: 0, total: m.size });
    setStored(m.sha256 ?? null);
    mine.current = true;
    try {
      // จำค่าเฉพาะเมื่อขนาดกับเวลาแก้ไฟล์ก่อนและหลังคำนวณตรงกัน ไฟล์ถูกเขียนระหว่างคำนวณไม่จำ (BUGS ข้อ 359.5)
      const st0 = await miStamp(m.path);
      const r = await infoApi.hash(m.path, algos);
      setProg(null);
      if (r) {
        const now = Date.now() / 1000;
        setH(r);
        setAt(now);
        const st1 = await miStamp(m.path);
        if (st0 && st0 === st1) miPut(m.path, { hash: { h: r, at: now, algos, stored: m.sha256 ?? null } }, st1);
      }
    } catch (e) {
      setProg(null);
      toast({ kind: "bad", title: "คำนวณค่า hash ไม่สำเร็จ", detail: String(e) });
    } finally {
      mine.current = false;
    }
  };
  const rows = h ? ALGOS.filter(([k]) => (h as unknown as Record<string, string | null>)[k]) : [];
  const val = (k: string) => (h as unknown as Record<string, string | null>)[k] ?? "";
  /** ชนิดที่ติ๊กไว้แต่ยังไม่มีค่า (ติ๊กเพิ่มหลังคำนวณแล้ว) · ชื่อบนจอ */
  const missing = h ? ALGOS.filter(([k]) => algos.includes(k) && !val(k)).map(([, l]) => l) : [];
  const copy = async (t: string, what: string) => {
    try {
      await navigator.clipboard.writeText(t);
      toast({ kind: "ok", title: `คัดลอก${what}แล้ว`, detail: "แถบนี้หายเองใน 1.5 วินาที" });
    } catch (e) {
      toast({ kind: "bad", title: "คัดลอกไม่สำเร็จ", detail: copyFail(e) });
    }
  };
  // อ่านไฟล์รอบเดียวคิดทุกแบบพร้อมกัน · บอกชื่อตัวหลัก SHA-256 ถ้าติ๊กไว้ (ต้นแบบ)
  const firstAlgo = algos.includes("sha256") ? "SHA-256" : (ALGOS.find(([k]) => algos.includes(k))?.[1] ?? "");
  return {
    toast,
    inLib,
    algos,
    setAlgos,
    h,
    at,
    stored,
    prog,
    paste,
    setPaste,
    cmp,
    other,
    running,
    elsewhere,
    settings,
    saveSt,
    saved,
    setSaved,
    saveHash,
    reveal,
    start,
    rows,
    val,
    missing,
    copy,
    firstAlgo,
  };
}
