/* การ์ดตัวเลขแถวบนของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944.4)
   ตัวเลขใหญ่นับขึ้นตอนเปิดหรือเปลี่ยนตัวกรอง ใต้ตัวเลขมีบรรทัดเสริมบอกบริบท การ์ดแรกมีแถบความครบของประวัติ */
import { useEffect, useRef, useState } from "react";
import { debutAge, type DashActress, type summary } from "../../lib/actressStats";

/** ตัวเลขนับขึ้นจากค่าเดิมไปค่าใหม่ใน 0.7 วินาที เครื่องที่ตั้งลดการเคลื่อนไหวขึ้นค่าทันที */
function Count({ to, digits = 0 }: { to: number; digits?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  // ลดการเคลื่อนไหว ขึ้นค่าจริงตอนวาดเลย ไม่ตั้งค่าใน effect (oxlint set-state-in-effect · BUGS ข้อ 970)
  const [still] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const start = from.current;
    if (still) {
      from.current = to;
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      const v = start + (to - start) * (1 - (1 - k) ** 3);
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, still]);
  return (
    <>
      {(still ? to : shown).toLocaleString("th-TH", { minimumFractionDigits: digits, maximumFractionDigits: digits })}
    </>
  );
}

type Sum = ReturnType<typeof summary>;

export default function DashKpis({ sum, list }: { sum: Sum; list: DashActress[] }) {
  const hs = list.flatMap((a) => (a.height && a.height > 120 ? [a.height] : []));
  const debuts = list.flatMap((a) => {
    const v = debutAge(a);
    return v === null ? [] : [v];
  });
  const debutMean = debuts.length ? debuts.reduce((a, b) => a + b, 0) / debuts.length : 0;
  const cupShare = sum.people ? list.filter((a) => (a.cup ?? "").toUpperCase() === sum.cup).length / sum.people : 0;
  const full = sum.people ? (sum.people - sum.incomplete) / sum.people : 0;
  return (
    <div className="adash-kpis" data-adash-kpis>
      <div className="adash-kpi lead">
        <span>นักแสดง</span>
        <b>
          <Count to={sum.people} />
          <small>คน</small>
        </b>
        <div className="adash-meter" aria-hidden>
          <i ref={(el) => el?.style.setProperty("--w", `${Math.round(full * 100)}%`)} />
        </div>
        <em>ประวัติครบ {Math.round(full * 100)}%</em>
      </div>
      <div className="adash-kpi">
        <span>เรื่องในคลัง</span>
        <b>
          <Count to={sum.movies} />
          <small>เรื่อง</small>
        </b>
        <em>เฉลี่ย {sum.people ? (sum.movies / sum.people).toFixed(1) : "–"} เรื่องต่อคน</em>
      </div>
      <div className="adash-kpi">
        <span>ส่วนสูงเฉลี่ย</span>
        <b>
          <Count to={sum.height} digits={1} />
          <small>cm</small>
        </b>
        <em>{hs.length ? `ตั้งแต่ ${Math.min(...hs)} ถึง ${Math.max(...hs)} cm` : "–"}</em>
      </div>
      <div className="adash-kpi">
        <span>สัดส่วนเฉลี่ย</span>
        <b className="trio">
          {sum.bust ? `${sum.bust.toFixed(0)}-${sum.waist.toFixed(0)}-${sum.hip.toFixed(0)}` : "–"}
        </b>
        <em>อก เอว สะโพก เป็น cm</em>
      </div>
      <div className="adash-kpi">
        <span>คัพที่พบบ่อย</span>
        <b>{sum.cup || "–"}</b>
        <em>ราว {Math.round(cupShare * 100)}% ของคนที่มีข้อมูล</em>
      </div>
      <div className="adash-kpi">
        <span>อายุเฉลี่ย</span>
        <b>
          <Count to={sum.age} digits={1} />
          <small>ปี</small>
        </b>
        <em>เดบิวต์เฉลี่ยตอน {debutMean ? debutMean.toFixed(1) : "–"} ปี</em>
      </div>
    </div>
  );
}
