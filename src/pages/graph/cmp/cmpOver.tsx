/* หน้าเทียบ แท็บซ้อนเทียบ (แยกจาก cmpBody.tsx BUGS ข้อ 1194) */
import type { CmpTabPg } from "./cmpTools";
import { label, tfmt } from "../common";
import { CmpChart, FILE_C, rmsDb, sgn, Stat } from "../compareParts";
import Dropdown from "../../../components/Dropdown";
import { VBar } from "../lanes/vrange";
import { FZoom } from "../zoom";
import { TimeScroll } from "../lanes/TimeScroll";
import { LABELS } from "../cmpLabels";

/** แท็บซ้อนเทียบ */
export function cmpOver(pg: CmpTabPg) {
  const {
    NM,
    cmpUse,
    OV,
    t0,
    t1,
    others,
    plotRef,
    common,
    setCmpCh,
    zoomBar,
    vrCmp,
    cmpGrab,
    filesKey,
    hiC,
    files,
    n,
    dur,
    panT,
    foot,
  } = pg;
  const idx = NM.map((x) => x.indexOf(cmpUse)),
    l = label(NM[0], cmpUse);
  const W = 600,
    base = rmsDb(OV[0], idx[0], t0, t1, W);
  // ไฟล์ที่ต่างจากไฟล์แรกมากที่สุดเป็นตัวสรุป
  const stats = others.map((f) => {
    const d2 = rmsDb(OV[f], idx[f], t0, t1, W);
    let sum = 0,
      cnt = 0,
      mx = 0,
      mxAt = t0;
    for (let x = 0; x < W; x++) {
      if (base[x] < -60 || d2[x] < -60) continue;
      const d = d2[x] - base[x];
      sum += Math.abs(d);
      cnt++;
      if (Math.abs(d) > Math.abs(mx)) {
        mx = d;
        mxAt = t0 + ((t1 - t0) * x) / W;
      }
    }
    return { f, avg: cnt ? sum / cnt : 0, mx, mxAt };
  });
  const top = stats.reduce((a, b) => (Math.abs(b.mx) > Math.abs(a.mx) ? b : a));
  return (
    <div className="plot cmpplot" data-plot ref={plotRef} data-cmpview="cmp">
      <div className="plothead">
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <b>ซ้อนเทียบ</b>
          <span className="psdch-seg">
            <div className="seg sm">
              {common.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={cmpUse === c ? "on" : ""}
                  onClick={() => setCmpCh(c)}
                  data-cmpch={c}
                >
                  {label(NM[0], c).code} {label(NM[0], c).th.split(" ")[0]}
                </button>
              ))}
            </div>
          </span>
          {/* หัวกราฟแคบ ปุ่มช่องเป็นดรอปดาวน์ ไฟล์ 5.1 7.1 มีหกถึงแปดปุ่ม (พี่กันสั่ง 13 พ.ย. 2569 "ตัวนี้เปลี่ยนเป็นดรอปดาวด้วย ถ้าจอเล็ก") */}
          <span className="psdch-dd" data-cmpchdd>
            <Dropdown
              label="ช่องที่ดู"
              value={cmpUse}
              onChange={setCmpCh}
              options={common.map((c) => ({
                value: c,
                label: `${label(NM[0], c).code} ${label(NM[0], c).th.split(" ")[0]}`,
              }))}
            />
          </span>
        </span>
        {zoomBar}
      </div>
      <div style={{ flex: "1 0 120px", display: "flex", gap: 8, minHeight: 0 }} onWheel={vrCmp.wheel}>
        <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex" }}>
          <CmpChart
            key="cmp"
            vr={vrCmp}
            grab={cmpGrab}
            fill
            height={120}
            deps={[filesKey, t0, t1, cmpUse, hiC]}
            lo={-48}
            hi={0}
            step={12}
            unit="dB"
            series={(w) =>
              OV.map((o, i) => [rmsDb(o, idx[i], t0, t1, w, hiC[files[i]]), FILE_C[i]] as [Float32Array, string])
            }
          />
          <VBar v={vrCmp} right={8} />
        </div>
        <FZoom value={vrCmp.z} onChange={vrCmp.setZ} />
      </div>
      <div className="small" style={{ margin: "6px 0 2px" }}>
        <b style={{ color: "var(--txt)" }}>
          {n === 2 ? `ผลต่าง ${LABELS[1]} ลบ ${LABELS[0]}` : `ผลต่าง แต่ละไฟล์ ลบ ${LABELS[0]}`}
        </b>{" "}
        กราฟแยก แกนบวกลบ 2 dB
      </div>
      <div style={{ marginRight: 30 }}>
        <CmpChart
          grab={cmpGrab}
          height={80}
          deps={[filesKey, t0, t1, cmpUse]}
          lo={-2}
          hi={2}
          step={1}
          unit="dB"
          diff
          series={(w) => {
            const x = rmsDb(OV[0], idx[0], t0, t1, w);
            return others.map((f) => {
              const y = rmsDb(OV[f], idx[f], t0, t1, w),
                d = new Float32Array(w);
              for (let i = 0; i < w; i++) d[i] = x[i] < -60 || y[i] < -60 ? 0 : y[i] - x[i];
              return [d, n === 2 ? "#7a4fb0" : FILE_C[f]] as [Float32Array, string];
            });
          }}
        />
      </div>
      <TimeScroll dur={dur} t0={t0} t1={t1} left={44} right={34} onPan={panT} />
      <Stat
        kind={Math.abs(top.mx) >= 1 ? "warn" : "info"}
        b={`ช่อง ${l.code}${n > 2 ? ` ${LABELS[top.f]}` : ""} ต่างกันเฉลี่ย ${top.avg.toFixed(1)} dB มากสุด ${sgn(top.mx)} dB ที่ ${tfmt(top.mxAt)}`}
        d={
          Math.abs(top.mx) >= 1
            ? "ต่างเกินราว 1 dB ที่หูเริ่มแยกได้ ลองเปิดฟังช่วงนั้นเทียบกัน"
            : "ต่ำกว่าที่หูแยกได้ (ราว 1 dB) และไม่นับช่วงที่เบากว่า −60 dB"
        }
      />
      {foot(
        n === 2 ? (
          <span>
            <span className="ln" style={{ background: "#7a4fb0" }} />
            ผลต่าง
          </span>
        ) : null,
      )}
    </div>
  );
}
