/* MediaInfo บนหน้าดูหนัง แผงขึ้นทับครึ่งขวาของภาพหนัง ครึ่งซ้ายยังเห็นหนัง เล่นต่อได้ระหว่างอ่าน (BUGS ข้อ 177.13 "มันจะขึ้นครึ่งหน้าจอหนัง ลองเเบบนี้ที")
   มีแค่ข้อความเหมือนเปิดไฟล์ในโปรแกรม MediaInfo บนคอม ไม่มีปก หรือแผงสรุป (177.12 "เอาเเค่ media infor เหมือนตอนกดดูในคอมน่ะ" "มันจะโล่งที่สุดน่ะ")
   กรอบเดียว ข้อความไม่มีกรอบซ้อนข้างใน (177.14 "เอาวงเดียว") · ข้อความชุดเดียวกับหน้า MediaInfo (.mi ใน styles/app/pages.css)
   แผงติดป้าย data-overmpv ภาพของ mpv เจาะช่องตรงแผง (useMpvFollow.ts) · ปิดด้วยปุ่มปิดหรือ Esc
   แผงวางนอกกรอบภาพหนัง (ชั้นบนสุดของหน้า) แล้ววัดตำแหน่งให้ทับครึ่งขวาของกรอบ เพราะตัวเจาะช่อง (mpvGeomOf) ข้ามของที่อยู่ในกรอบ
   เดิมวางในกรอบ ภาพหนังทับแผง (BUGS ข้อ 177.13 "ภาพหนังทับ midiainfor") */
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CardIcon, Phr, Skel } from "../../components/ui";
import { infoApi, type MiSection } from "../../lib/api";
import { useEscClose } from "../../lib/popup";
import { usePageActive } from "../../lib/pageActive";
import { useOnChange } from "../../lib/useOnChange";

export default function MiPop({
  path,
  frame,
  onClose,
}: {
  path: string;
  frame: HTMLElement | null;
  onClose: () => void;
}) {
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  // แผงวาดที่ body จึงไม่ถูกซ่อนตามหน้าดูหนัง ไปหน้าอื่นแล้วซ่อนแผงและหยุดวัดทุกเฟรม (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 13 เดิมวัด 60 ครั้งต่อวินาทีค้างตลอด)
  const active = usePageActive();
  // ตามกรอบภาพหนังทุกครั้งที่ขนาดหรือตำแหน่งเปลี่ยน (เมนูซ้ายย่อขยาย หน้าต่างเปลี่ยนขนาด เต็มจอ)
  useLayoutEffect(() => {
    if (!frame || !active) return;
    // กว้าง 40% ของกรอบ อย่างน้อย 420 จุด ชิดขวา (BUGS ข้อ 177.17 "ย่อเเถบมีเดียอินโฟลงอีก" เดิมครึ่งกรอบ)
    const fit = () => {
      const r = frame.getBoundingClientRect(),
        w = Math.min(r.width, Math.max(420, Math.round(r.width * 0.4))),
        l = r.right - w;
      setBox((b) =>
        b && b.left === l && b.top === r.top && b.width === w && b.height === r.height
          ? b
          : { left: l, top: r.top, width: w, height: r.height },
      );
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(frame);
    window.addEventListener("resize", fit);
    let raf = 0;
    const loop = () => {
      fit();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
      cancelAnimationFrame(raf);
    };
  }, [frame, active]);
  const [info, setInfo] = useState<MiSection[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEscClose(true, onClose);
  // คอลัมน์ชื่อหัวข้อกว้างเท่าชื่อที่ยาวที่สุดของไฟล์นี้ ไม่เว้นช่องว่างก่อน : (BUGS ข้อ 177.17 "มันยังมีช่องไฟตรงกลาง" เดิมตายตัว 270 จุด)
  // ไม่เกิน 26 ตัวอักษร ชื่อหัวข้อไม่กี่ตัวที่ยาวกว่านั้น (Format settings, Reference frames) ตัดลงบรรทัดสอง ฝั่งค่าได้ที่มากขึ้น
  const keyCh = info ? Math.min(26, Math.max(8, ...info.flatMap((s) => s.rows.map(([k]) => k.length))) + 1) : 24;
  useOnChange([path], () => {
    setInfo(null);
    setErr(null);
  });
  useEffect(() => {
    let live = true;
    infoApi
      .mediaInfo(path)
      .then((r) => {
        if (live) setInfo(r.sections);
      })
      .catch((e) => {
        if (live) setErr(String(e));
      });
    return () => {
      live = false;
    };
  }, [path]);
  return (
    box &&
    active &&
    createPortal(
      <aside
        className="mipane"
        style={{ ...box, "--mik": `${keyCh}ch` } as React.CSSProperties}
        data-overmpv
        data-winfopop
        aria-label="MediaInfo"
        // แผงอยู่ใน React ใต้กรอบภาพหนัง คลิกบนแผงไม่ส่งต่อไปสั่งหยุดหรือเล่น คลิกขวาไม่เปิดเมนูของภาพ
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        <div className="mipane-head">
          <b>MediaInfo</b>
          {/* ปุ่มปิด (177.12 "ปุ่มปิดล่ะ" หลังแคลร์เอาออกเอง) */}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} data-mipop-close>
            ปิด
          </button>
        </div>
        <div className="mipane-body">
          {err ? (
            <div className="stat bad">
              <CardIcon kind="bad" />
              <div>
                <b>อ่าน MediaInfo ไม่ได้</b>
                <Phr>{err}</Phr>
              </div>
            </div>
          ) : !info ? (
            <div className="mi" aria-busy="true">
              {Array.from({ length: 14 }, (_, i) => (
                <Skel key={i} w={`${40 + ((i * 37) % 50)}%`} h={12} style={{ margin: "8px 0" }} />
              ))}
            </div>
          ) : (
            <div className="mi" data-mi>
              {info.map((s, i) => (
                <div key={i}>
                  <div className="mih">
                    <span>{s.title}</span>
                  </div>
                  {s.rows.map(([k, v], j) => (
                    <div key={j} className="mir">
                      <span>{k}</span>
                      <span>:</span>
                      <span>{v}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>,
      document.body,
    )
  );
}
