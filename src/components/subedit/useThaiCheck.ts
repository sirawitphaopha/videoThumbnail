/* คำไทยในบรรทัดที่กำลังแก้ซึ่งไม่อยู่ในรายการคำ ขึ้นท้ายแถวล่างของช่องแก้ข้อความ (BUGS ข้อ 241.6)
   ตัวตัดคำตามหัวข้อซับไตเติลในหน้าตั้งค่า (OcrCfg.thaiSeg) · พิมพ์หยุด 350 ms ค่อยตรวจ ไม่มีอักษรไทยไม่เรียกฝั่ง Rust */
import { useEffect, useState } from "react";
import { ocrApi } from "../../lib/api";
import { useOcrJob } from "../../lib/ocrJob";

export function useThaiCheck(text: string): string[] {
  const engine = useOcrJob().cfg.thaiSeg ?? "kham";
  const [words, setWords] = useState<string[]>([]);
  useEffect(() => {
    if (!engine || !/[฀-๿]/.test(text)) { setWords([]); return; }
    let live = true;
    const t = window.setTimeout(() => { ocrApi.thaiCheck(text, engine).then((w) => { if (live) setWords(Array.isArray(w) ? w : []); }, () => { if (live) setWords([]); }); }, 350);
    return () => { live = false; window.clearTimeout(t); };
  }, [text, engine]);
  return words;
}
