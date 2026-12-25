/* หน้า OCR ตาราง แถวเลือกตัวอ่าน ช่องแก้ข้อความ ตรวจทานทีละภาพ
   แยกจาก OcrPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 7.1) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { type OcrRow, rowReasons } from "../../lib/ocrJob";
import type { SubImg } from "../../lib/api";
import { FlagChips, FLAG_TIP, ts } from "./tips";
import { BgPick, BigView, LineImg, Txt } from "./images";
import { IbTick, IcExpand } from "../../components/icons";
import InfoTip from "../../components/InfoTip";

/* ---------- ตาราง ---------- */
/** แถวหนึ่งของตาราง OCR · แยกเป็นชิ้นที่วาดใหม่เฉพาะเมื่อข้อมูลของแถวนั้นเปลี่ยน (BUGS ข้อ 346.1 ⑥)
    เดิมทุกแถวอยู่ในก้อนเดียวกับตาราง พิมพ์ในช่องแก้ข้อความหรือภาพชุดใหม่มาถึงทีหนึ่ง วาดใหม่ทั้งพันแถว */
const OcrTr = memo(function OcrTr({
  r,
  i,
  on,
  img,
  onPick,
}: {
  r: OcrRow;
  i: number;
  on: boolean;
  img: SubImg | undefined;
  onPick: (e: React.MouseEvent, i: number) => void;
}) {
  const rs = rowReasons(r);
  return (
    <tr
      data-n={r.item.n}
      data-i={i}
      className={(on ? "on" : "") + (rs.length ? " flag" : "")}
      aria-selected={on}
      onClick={(e) => onPick(e, i)}
    >
      <td className="num">
        {r.item.n}
        {r.item.forced && (
          <span className="ocr-forced" title="ซับบังคับ (forced) ขึ้นแม้ปิดซับ">
            บังคับ
          </span>
        )}
      </td>
      <td className="ocr-time">
        {ts(r.item.start)}
        <span>{r.item.end != null ? `${(r.item.end - r.item.start).toFixed(1)} วิ` : ""}</span>
      </td>
      <td>
        <LineImg img={img} n={r.item.n} zoom={false} />
      </td>
      <td className="ocr-zcol">
        <ZoomCell img={img} n={r.item.n} />
      </td>
      <td>
        {r.state === "done" ? (
          r.text ? (
            <Txt r={r} />
          ) : (
            <span className="small ocr-dim">ไม่มีข้อความ</span>
          )
        ) : r.state === "work" ? (
          <span className="small ocr-reading">กำลังอ่าน…</span>
        ) : r.state === "fail" ? (
          <span className="small ocr-dim" title={r.error ?? undefined}>
            อ่านไม่สำเร็จ
          </span>
        ) : (
          <span className="small ocr-dim">—</span>
        )}
      </td>
      <td>
        {r.state === "done" ? (
          rs.length ? (
            <FlagChips rs={rs} />
          ) : (
            <span className="ocr-ok">
              <IbTick size={13} />
              {r.ok ? "ตรวจแล้ว" : "ไม่มีจุดสงสัย"}
            </span>
          )
        ) : null}
      </td>
    </tr>
  );
});
/** แถวที่วาดก่อนตอนเปิดหน้า ที่เหลือวาดต่อหลังจอขึ้นแล้ว (ข้อ 346.1 ⑥) */
const FIRST_ROWS = 200;

export function OcrTable({
  rows,
  sel,
  setSel,
  onlyFlag,
  onlyForced,
  imgs,
  need,
  current,
  multi,
  setMulti,
  empty,
}: {
  empty?: string;
  rows: OcrRow[];
  sel: number;
  setSel: (i: number) => void;
  onlyFlag: boolean;
  onlyForced: boolean;
  imgs: Map<number, SubImg>;
  need: (n: number) => void;
  current: number | null;
  multi: Set<number>;
  setMulti: (s: Set<number>) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const list = rows
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => (!onlyFlag || rowReasons(r).length) && (!onlyForced || r.item.forced));
  // ขอภาพของแถวที่เห็นในกรอบ · ตัวดูสร้างครั้งเดียวต่อตาราง แถวที่เพิ่มหรือหายตามตัวกรองผูกและถอดเองผ่าน MutationObserver
  // เดิมไม่มีเงื่อนไขของ effect ทุกครั้งที่หน้าวาดใหม่ (พิมพ์ในช่องแก้ข้อความ ตัวอ่านอ่านเสร็จทีละภาพ) ถอดแล้วผูกใหม่ทุกแถว
  // ซับพันภาพคือพันแถวต่อการวาดหนึ่งครั้ง (BUGS ข้อ 346.1 ⑦) · need เก็บในตัวผูก ใช้ตัวล่าสุดเสมอโดยไม่ต้องสร้างตัวดูใหม่
  const needRef = useRef(need);
  useEffect(() => {
    needRef.current = need;
  }, [need]);
  const ioRef = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) if (e.isIntersecting) needRef.current(Number((e.target as HTMLElement).dataset.n));
      },
      { root: el, rootMargin: "300px 0px" },
    );
    ioRef.current = io;
    const watch = (n: Node) => {
      if (n instanceof HTMLElement) {
        if (n.matches("tr[data-n]")) io.observe(n);
        n.querySelectorAll("tr[data-n]").forEach((tr) => io.observe(tr));
      }
    };
    const unwatch = (n: Node) => {
      if (n instanceof HTMLElement) {
        if (n.matches("tr[data-n]")) io.unobserve(n);
        n.querySelectorAll("tr[data-n]").forEach((tr) => io.unobserve(tr));
      }
    };
    el.querySelectorAll("tr[data-n]").forEach((tr) => io.observe(tr));
    const mo = new MutationObserver((ms) => {
      for (const m of ms) {
        m.addedNodes.forEach(watch);
        m.removedNodes.forEach(unwatch);
      }
    });
    mo.observe(el, { childList: true, subtree: true });
    if (import.meta.env.DEV) {
      const w = window as unknown as { __ocrIoMade?: number };
      w.__ocrIoMade = (w.__ocrIoMade ?? 0) + 1;
    }
    return () => {
      mo.disconnect();
      io.disconnect();
      ioRef.current = null;
    };
  }, []);
  // ภาพถูกล้างทั้งชุด (วาดสีของ VobSub ใหม่) แถวที่อยู่ในกรอบอยู่แล้วไม่ได้เลื่อนเข้าใหม่ ตัวดูจึงไม่แจ้ง ภาพค้างเป็นกล่องโหลดทุกแถว
  // ผูกแถวใหม่ให้ตัวดูแจ้งสถานะครั้งแรกอีกรอบ แถวที่เห็นจึงขอภาพใหม่ (เทสเต็มเครื่องบ้าน check-ocr · BUGS ข้อ 500)
  useEffect(() => {
    const el = box.current,
      io = ioRef.current;
    if (!el || !io || imgs.size) return;
    el.querySelectorAll("tr[data-n]").forEach((tr) => {
      io.unobserve(tr);
      io.observe(tr);
    });
  }, [imgs]);
  // แถวที่เพิ่งผูก ตัวดูแจ้งสถานะครั้งแรกเองทันที แถวที่โผล่ในกรอบตอนเปลี่ยนตัวกรองจึงได้ขอภาพโดยไม่ต้องสั่งเพิ่ม
  // ตอนเปิดหน้าวาดก่อน 200 แถว (หรือถึงแถวที่เลือกอยู่บวก 60) จอขึ้นได้ทันที ที่เหลือวาดต่อหลังจอขึ้นหนึ่งเฟรม (ข้อ 346.1 ⑥)
  // แถวต่อท้ายข้างล่าง ตำแหน่งแถวที่เห็นอยู่ไม่ขยับ
  const [allRows, setAllRows] = useState(false);
  useEffect(() => {
    if (allRows) return;
    let t = 0;
    const raf = requestAnimationFrame(() => {
      t = window.setTimeout(() => setAllRows(true), 0);
    });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [allRows]);
  const selAt = list.findIndex((x) => x.i === (current ?? sel));
  const shown = allRows ? list : list.slice(0, Math.max(FIRST_ROWS, selAt + 60));
  // แถวที่เลือกหรือกำลังอ่านเลื่อนมาให้เห็น
  useEffect(() => {
    const i = current ?? sel;
    box.current?.querySelector(`tr[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current, sel, allRows]);
  // ตัวกดแถวเดียวกันทุกแถว (แถวที่ไม่เปลี่ยนจึงไม่วาดใหม่) อ่านค่าล่าสุดผ่านตัวผูก
  const pickRef = useRef<(e: React.MouseEvent, i: number) => void>(() => {});
  const pick = (e: React.MouseEvent, i: number) => {
    // Ctrl เลือกเพิ่มหรือเอาออก Shift เลือกช่วงจากบรรทัดที่เลือกอยู่ แบบตารางของ Subtitle Edit
    // เลือกได้เฉพาะแถวที่เห็น · เปิดสวิตช์เฉพาะจุดที่ต้องตรวจแล้วแถวที่ซ่อนไม่โดนเลือกไปลบหรือเติมข้อความ (ผู้ช่วยตรวจทาน U2)
    const seen = new Set(list.map((x) => x.i));
    if (e.ctrlKey || e.metaKey) {
      const m = new Set(multi.size ? multi : seen.has(sel) ? [sel] : []);
      if (m.has(i)) m.delete(i);
      else m.add(i);
      setMulti(m);
      setSel(i);
      return;
    }
    if (e.shiftKey) {
      const m = new Set<number>();
      const a = seen.has(sel) ? sel : i;
      for (let k = Math.min(a, i); k <= Math.max(a, i); k++) if (seen.has(k)) m.add(k);
      setMulti(m);
      return;
    }
    setMulti(new Set());
    setSel(i);
  };
  useEffect(() => {
    pickRef.current = pick;
  });
  const onPick = useCallback((e: React.MouseEvent, i: number) => pickRef.current(e, i), []);
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __ocrRowsShown: shown.length });
  }, [shown.length]);
  return (
    <div className="ocr-grid" ref={box} data-ocr-table>
      <table>
        <colgroup>
          <col style={{ width: 52 }} />
          <col style={{ width: 120 }} />
          <col style={{ width: 240 }} />
          <col style={{ width: 40 }} />
          <col />
          <col style={{ width: 176 }} />
        </colgroup>
        <thead>
          <tr>
            <th className="num">#</th>
            <th>เวลา</th>
            <th>
              <span className="ocr-th">
                ภาพ
                <BgPick />
              </span>
            </th>
            <th aria-label="ขยายภาพ" />
            <th>ข้อความ</th>
            <th>
              <span className="ocr-th">
                ตรวจ
                <InfoTip title="จุดที่ต้องตรวจ" tip={FLAG_TIP} />
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {/* หน้า OCR แบบเปล่า แถวว่างเต็มตาราง (BUGS ข้อ 261.8 พี่กันสั่ง "ใส่เเถวว่างไปเลย") */}
          {empty &&
            !list.length &&
            Array.from({ length: 30 }, (_, k) => (
              <tr key={`e${k}`} className="ocr-blankrow" data-ocr-empty aria-label={k === 0 ? empty : undefined}>
                <td />
                <td />
                <td />
                <td />
                <td />
                <td />
              </tr>
            ))}
          {shown.map(({ r, i }) => (
            <OcrTr key={i} r={r} i={i} on={sel === i || multi.has(i)} img={imgs.get(r.item.n)} onPick={onPick} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
function ZoomCell({ img, n }: { img: SubImg | undefined; n: number }) {
  const [big, setBig] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost btn-sm ocr-zb"
        title="ขยายดูเต็มหน้าต่าง"
        aria-label={`ขยายดูภาพ ${n} เต็มหน้าต่าง`}
        disabled={!img}
        onClick={(e) => {
          e.stopPropagation();
          setBig(true);
        }}
      >
        <IcExpand size={13} />
      </button>
      {big && img && <BigView img={img} n={n} line onClose={() => setBig(false)} />}
    </>
  );
}
