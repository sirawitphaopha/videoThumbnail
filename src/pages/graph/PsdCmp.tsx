/* ความถี่เฉลี่ยของไฟล์ที่เทียบ วาดซ้อนกันบนแกนเดียว
   แยกจาก CompareView.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 7) เนื้อโค้ดยกมาทั้งก้อน */
import { type PsdCmpProps, PsdCmpZoom, usePsdCmp } from "./cmp/usePsdCmp";
import { VBar } from "./lanes/vrange";
import { FZoom } from "./zoom";
import { TimeScroll } from "./lanes/TimeScroll";
import { minus, noteOf } from "./common";
import { LABELS } from "./cmpLabels";
import { Stat } from "./compareParts";

/** ความถี่เฉลี่ยของสองไฟล์ · แกนนอนแบบล็อก 20 Hz ถึงครึ่งอัตราสุ่มที่สูงกว่า · ชี้แล้วบอกค่าของทั้งสองไฟล์กับผลต่าง */
export function PsdCmp(pg: PsdCmpProps) {
  const { list, f, setF, vr, hr, grab } = pg;
  const d = { ...pg, ...usePsdCmp(pg) };
  const { L, R, T, Bm, at, fmax, ref } = d;
  // ผลต่างช่วงที่ได้ยิน · ไม่นับช่วงที่เบากว่า −100 dB ทั้งคู่
  // หลายไฟล์ เอาไฟล์ที่ต่างจากไฟล์แรกมากสุดเป็นตัวสรุป
  const a = list[0];
  let mx = 0,
    mxF = 0,
    mxI = 1,
    low = 0;
  for (let li = 1; li < list.length; li++) {
    const b = list[li];
    for (let fr = 20; fr <= Math.min(20000, a.rate / 2, b.rate / 2); fr *= 1.01) {
      const va = at(a, fr),
        vb = at(b, fr);
      if (va < -100 && vb < -100) continue;
      const d = vb - va;
      if (Math.abs(d) > Math.abs(mx)) {
        mx = d;
        mxF = fr;
        mxI = li;
      }
    }
    for (let fr = 20; fr <= Math.min(15000, a.rate / 2, b.rate / 2); fr *= 1.01) {
      const va = at(a, fr),
        vb = at(b, fr);
      if (va < -100 && vb < -100) continue;
      low = Math.max(low, Math.abs(vb - va));
    }
  }
  const fTxt = (fr: number) => (fr >= 1000 ? `${(fr / 1000).toFixed(1)} kHz` : `${Math.round(fr)} Hz`);
  return (
    <>
      <div style={{ flex: "1 0 180px", display: "flex", gap: 8, minHeight: 0 }}>
        <div
          className={grab.cls}
          {...grab.props}
          style={{ position: "relative", flex: 1, minWidth: 0 }}
          onWheel={vr.wheel}
          onPointerMove={(e) => {
            if (grab.move(e)) return;
            const r = e.currentTarget.getBoundingClientRect(),
              PW = r.width - L - R,
              x = e.clientX - r.left - L;
            if (x >= 0 && x <= PW) setF(20 * Math.pow(fmax / 20, hr.b + x / PW / hr.z));
          }}
          onPointerLeave={() => setF(null)}
          data-cmppsd
        >
          <canvas className="cv fillcv" ref={ref} />
          <VBar v={vr} right={R + 4} top={T} bottom={Bm} />
        </div>
        <FZoom value={vr.z} onChange={vr.setZ} />
      </div>
      <div style={{ marginRight: 30 }} data-cmppsdhscroll>
        <TimeScroll
          dur={1}
          t0={hr.b}
          t1={hr.b + 1 / hr.z}
          left={L}
          right={R}
          onPan={(c) => hr.setB(hr.clampB(c - 0.5 / hr.z, hr.z))}
        />
      </div>
      <div className="psdread" data-cmppsdread>
        <PsdCmpZoom pg={d} />
        <span className="lbl">ตำแหน่งชี้</span>
        <span className="psdbox" style={{ whiteSpace: "normal" }}>
          {f == null
            ? "ชี้บนกราฟเพื่อดูค่า"
            : `${fTxt(f)} (${noteOf(f)}) = ${list.map((p, i) => `${LABELS[i]} ${minus(at(p, f).toFixed(0))} dB`).join(", ")}${list.length === 2 ? ` ต่างกัน ${Math.abs(at(list[1], f) - at(a, f)).toFixed(1)} dB` : ""}`}
        </span>
        <span className="lbl">ต่างมากสุดช่วงที่ได้ยิน</span>
        <span className="psdbox">
          {fTxt(mxF)} {LABELS[mxI]}
          {mx < 0 ? "บางลง" : "หนาขึ้น"} {Math.abs(mx).toFixed(1)} dB
        </span>
      </div>
      <Stat
        kind={low > 3 ? "warn" : "info"}
        b={`ช่วงที่ได้ยิน 20 Hz ถึง 15 kHz ${list.length === 2 ? "สองเส้น" : `ทุกเส้นจาก${LABELS[0]}`}ต่างกันไม่เกิน ${low.toFixed(1)} dB`}
        d={`ต่างมากสุดในช่วง 20 Hz ถึง 20 kHz ที่ ${fTxt(mxF)} ${LABELS[mxI]}${mx < 0 ? "บางลง" : "หนาขึ้น"} ${Math.abs(mx).toFixed(1)} dB`}
      />
    </>
  );
}
