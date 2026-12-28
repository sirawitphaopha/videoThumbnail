/* ปุ่มขึ้นบนสุด ลงล่างสุด ของกล่องที่เลื่อนยาว เช่นหน้าต่างอ่านไฟล์สัญญา (BUGS ข้อ 236.10.1 พี่กันสั่ง "ขอปุ่มขึ้นสุดลงสุด")
   ทำตามสกิล web-craft 6.21 · บนสุดซ่อนปุ่มขึ้น ล่างสุดซ่อนปุ่มลง เนื้อหาสั้นกว่ากล่องซ่อนทั้งคู่
   เพิ่งเลื่อนภายใน 1.5 วินาทีชัด หยุดแล้วจาง 32% ชี้แล้วชัด · กล่องครอบไม่รับการกด ปุ่มที่ซ่อนกดไม่ได้ ปุ่มที่จางยังกดได้
   ตำแหน่งปุ่มตายตัว ขึ้นอยู่บน ลงอยู่ล่าง · กดแล้วค่อย ๆ เลื่อนทีละเฟรม ผู้ใช้หมุนล้อ แตะ หรือกดคีย์ หยุดทันที แท็บที่ซ่อนไปถึงทันที
   วางเป็นลูกตัวท้ายของเนื้อหาในกล่องที่เลื่อน (ตรึงขอบล่างของกล่องด้วย position sticky) · target หากล่องที่เลื่อนจากตัวมันเอง */
import { useEffect, useRef, useState } from "react";
import { IcToBottom, IcToTop } from "./icons";

export default function JumpBtns({ target = ".dlg" }: { target?: string }) {
  const me = useRef<HTMLDivElement>(null);
  const [st, setSt] = useState({ up: false, down: false });
  const [awake, setAwake] = useState(false);
  const glide = useRef<(() => void) | null>(null);

  useEffect(() => {
    const box = me.current?.closest<HTMLElement>(target);
    if (!box) return;
    let raf = 0,
      sleepT = 0;
    const measure = () => {
      raf = 0;
      const max = box.scrollHeight - box.clientHeight;
      const up = max > 4 && box.scrollTop > 4,
        down = max > 4 && box.scrollTop < max - 4;
      setSt((p) => (p.up === up && p.down === down ? p : { up, down }));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
      setAwake(true);
      window.clearTimeout(sleepT);
      sleepT = window.setTimeout(() => setAwake(false), 1500);
    };
    // ความสูงเนื้อหาเปลี่ยนเอง (สลับแท็บ กรอง) วัดใหม่โดยไม่ปลุกปุ่ม
    const ro = new ResizeObserver(() => {
      if (!raf) raf = requestAnimationFrame(measure);
    });
    ro.observe(box);
    if (box.firstElementChild) ro.observe(box.firstElementChild);
    const mo = new MutationObserver(() => {
      if (!raf) raf = requestAnimationFrame(measure);
    });
    mo.observe(box, { childList: true, subtree: true });
    box.addEventListener("scroll", onScroll, { passive: true });
    measure();
    return () => {
      box.removeEventListener("scroll", onScroll);
      ro.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(sleepT);
      glide.current?.();
    };
  }, [target]);

  const go = (toBottom: boolean) => {
    const box = me.current?.closest<HTMLElement>(target);
    if (!box) return;
    glide.current?.();
    // ท้ายกล่องขยับได้ระหว่างเลื่อน รายการยาวที่วาดเฉพาะแถวใกล้จอ แถวจริงสูงไม่เท่าที่กะไว้ จึงถามปลายทางใหม่ทุกเฟรม (BUGS ข้อ 719.7)
    const end = () => (toBottom ? box.scrollHeight - box.clientHeight : 0);
    const start = box.scrollTop,
      dist = end() - start;
    if (document.hidden || Math.abs(dist) < 2) {
      box.scrollTop = end();
      return;
    }
    const dur = Math.min(620, Math.max(280, Math.abs(dist) * 0.42));
    const t0 = performance.now();
    let id = 0,
      more = 6; // ถึงแล้วตามท้ายกล่องต่ออีกไม่กี่เฟรม แถวสุดท้ายเพิ่งวาด
    const stop = () => {
      cancelAnimationFrame(id);
      box.removeEventListener("wheel", stop);
      box.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
      glide.current = null;
    };
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur),
        e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      box.scrollTop = start + (end() - start) * e;
      if (k < 1 || more-- > 0) id = requestAnimationFrame(step);
      else stop();
    };
    box.addEventListener("wheel", stop, { passive: true });
    box.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    glide.current = stop;
    id = requestAnimationFrame(step);
  };

  return (
    <div ref={me} className="jumpwrap" data-jump>
      <div className="jumpbox">
        <button
          type="button"
          className="jumpbtn up"
          data-show={st.up}
          data-awake={awake}
          aria-label="ขึ้นบนสุด"
          title="ขึ้นบนสุด"
          tabIndex={st.up ? 0 : -1}
          onClick={() => go(false)}
          data-jump-up
        >
          <IcToTop />
        </button>
        <button
          type="button"
          className="jumpbtn down"
          data-show={st.down}
          data-awake={awake}
          aria-label="ลงล่างสุด"
          title="ลงล่างสุด"
          tabIndex={st.down ? 0 : -1}
          onClick={() => go(true)}
          data-jump-down
        >
          <IcToBottom />
        </button>
      </div>
    </div>
  );
}
