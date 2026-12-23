/* หน้าต่างถามตอนกดปิดโปรแกรม (แผนขั้น 1 · TECH-REVIEW ข้อ 7 · มอคอัปจับคู่ปก หน้าต่างถาม)
   ฝั่ง Rust กันปิดไว้แล้วส่งเหตุการณ์มา (app/jobs.rs guard_close) · หน้านี้แค่ถาม · หน้าจอไม่มีสิทธิ์ปิดหน้าต่างเองข้ามตัวกัน
   ถามทีละเรื่อง งานที่กำลังทำก่อน แล้วคู่รูปปกที่ยังไม่ยืนยัน แล้วซับที่ยังไม่บันทึก · หน้าต่างละไฟล์อยู่ closeguard/ */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { inApp } from "../lib/api";
import JobsAsk from "./closeguard/JobsAsk";
import PairsAsk from "./closeguard/PairsAsk";
import SubAsk from "./closeguard/SubAsk";

export default function CloseGuard({ onGoLink, onGoSub }: { onGoLink: () => void; onGoSub: () => void }) {
  const [jobs, setJobs] = useState(0);
  const [pairs, setPairs] = useState(false);
  const [subName, setSubName] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (!inApp) return;
    let live = true;
    const offs: (() => void)[] = [];
    const keep = (u: () => void) => {
      if (live) offs.push(u);
      else u();
    };
    const again = () => setAsked((n) => n + 1);
    listen<number>("close-blocked", (e) => setJobs(e.payload || 1)).then(keep);
    listen<number>("close-pairs", () => {
      again();
      setPairs(true);
    }).then(keep);
    listen<string>("close-subdirty", (e) => {
      again();
      setSubName(e.payload || "ซับ");
    }).then(keep);
    return () => {
      live = false;
      offs.forEach((u) => u());
    };
  }, []);

  return (
    <>
      <JobsAsk jobs={jobs} onBack={() => setJobs(0)} />
      <PairsAsk open={pairs && !jobs} asked={asked} onDone={() => setPairs(false)} onGoLink={onGoLink} />
      <SubAsk
        open={!!subName && !jobs && !pairs}
        name={subName}
        asked={asked}
        onDone={() => setSubName(null)}
        onGoSub={onGoSub}
      />
    </>
  );
}
