/* งานของแผงประวัตินักแสดง ดึงประวัติคนเดียว เก็บรูปโปรไฟล์ และลบประวัติที่บันทึกไว้
   แยกจาก JavActressProfile.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useEffect, useState } from "react";
import { useToast } from "../../components/Toasts";
import { PROFILES_CHANGED } from "../../lib/actressProfiles";
import { javApi, type ActressProfile } from "../../lib/api";
import { readProfile, sendScan } from "../../lib/profileFetch";
import { openProfileReview } from "../../lib/profileReview";

/** want ชื่อที่ใช้ค้นบนเว็บ · old ชื่อเก่าไว้ค้นต่อเมื่อไม่เจอ */
export function useActressFetch(name: string, want: string, prof: ActressProfile | null, old: string[] = []) {
  const toast = useToast();
  // ปุ่มดึงของคนเดียว ขั้นตอนเดียวกับดึงรวม (สแกน ข้ามผลค้นหา) แล้วขึ้นหน้าต่างตรวจทีละคน ไม่เปิดหน้าต่างรวม
  // (BUGS ข้อ 584.210 พี่กัน "ก็ทำให้มันเหมือนกันสิวะ" · 584.210.2 "จะขึ้นหน้าต่างรวใทำไม มันดึงคนเดียว") · เดิมเปิดหน้าเว็บแล้วรอผู้ใช้กดอ่านเอง (ข้อ 584.128)
  const [busy, setBusy] = useState(false);
  const fetchNow = async () => {
    if (busy) return;
    setBusy(true);
    let keepWeb = false;
    try {
      const s = await readProfile(want, name, { i: 1, n: 1 }, sendScan, undefined, old);
      if (s.kind === "profile" && s.profile) openProfileReview(name, s.profile);
      else if (s.kind === "many") {
        keepWeb = true;
        toast({
          kind: "info",
          title: "เจอหลายคนชื่อคล้ายกัน",
          detail: `${s.candidates
            .slice(0, 5)
            .map((c) => c.name)
            .join(", ")} เลือกคนในหน้าต่างเว็บ แล้วกดอ่านประวัตินักแสดงที่แถบบน`,
          ms: 9000,
        });
      } else {
        keepWeb = true;
        toast({
          kind: "info",
          title: "ไม่เจอคนนี้บน minnano-av",
          detail: "ลองค้นชื่ออื่นในหน้าต่างเว็บ แล้วกดอ่านประวัตินักแสดงที่แถบบน",
          ms: 8000,
        });
      }
    } catch (e) {
      keepWeb = true;
      toast({
        kind: "info",
        title: /Cloudflare|ไม่ใช่หน้า minnano/.test(String(e)) ? "ติดด่านของ minnano-av" : "ดึงประวัติไม่สำเร็จ",
        detail: /Cloudflare|ไม่ใช่หน้า minnano/.test(String(e)) ? "ผ่านด่านในหน้าต่างเว็บก่อน แล้วกดดึงประวัติอีกครั้ง" : String(e),
        ms: 8000,
      });
    } finally {
      sendScan(null);
      // ได้ประวัติแล้วปิดหน้าต่างเว็บเหมือนดึงรวม · ต้องใช้หน้าต่างต่อไม่ปิด (ข้อ 584.195)
      if (!keepWeb) void javApi.webClose().catch(() => {});
      setBusy(false);
    }
  };
  // รูปโปรไฟล์จาก minnano-av เก็บเพิ่มเป็นรูปหนึ่งของคนนี้ ป้ายเว็บ รูปที่ใช้อยู่ไม่เปลี่ยน (BUGS ข้อ 584.103 584.104)
  // เก็บรูปนี้ไปแล้วหรือยัง นับจากไฟล์ในเครื่อง ขึ้นปุ่มเฉพาะตอนยังไม่ได้เก็บ (BUGS ข้อ 584.217 พี่กัน "ถ้าเก็บมาเเล้ว ต้องมีปุ่มนี้ไหม" "ทำมา")
  const [photoTodo, setPhotoTodo] = useState(false);
  useEffect(() => {
    let live = true;
    const url = prof?.photo;
    const check = () => {
      if (!url) {
        setPhotoTodo(false);
        return;
      }
      void javApi
        .actressPhotoPending(name, [url])
        .then((n) => {
          if (live) setPhotoTodo(n > 0);
        })
        .catch(() => {
          if (live) setPhotoTodo(true);
        });
    };
    check();
    window.addEventListener("jav-actress-photos-changed", check);
    return () => {
      live = false;
      window.removeEventListener("jav-actress-photos-changed", check);
    };
  }, [name, prof?.photo]);
  const takePhoto = async () => {
    if (!prof?.photo) return;
    try {
      const got = (await javApi.actressPhotoFetch(name, [prof.photo])).all;
      toast({
        kind: got.length ? "ok" : "info",
        title: got.length ? "เก็บรูปจาก minnano-av แล้ว" : "มีรูปนี้อยู่แล้ว",
        detail: "ดูได้ที่แถบรูปทั้งหมด",
      });
      window.dispatchEvent(new Event("jav-actress-photos-changed"));
    } catch (e) {
      toast({ kind: "bad", title: "เก็บรูปไม่สำเร็จ", detail: String(e) });
    }
  };

  const removeProf = async () => {
    try {
      await javApi.actressProfileRemove(name);
      window.dispatchEvent(new Event(PROFILES_CHANGED));
      toast({ kind: "ok", title: `ลบประวัติของ ${name} แล้ว`, detail: "รูปยังอยู่ กดดึงประวัติเพื่อดึงใหม่" });
    } catch (e) {
      toast({ kind: "bad", title: "ลบประวัติไม่สำเร็จ", detail: String(e) });
    }
  };

  return { busy, fetchNow, photoTodo, takePhoto, removeProf };
}
