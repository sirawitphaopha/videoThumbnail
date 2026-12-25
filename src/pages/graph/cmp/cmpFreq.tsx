/* หน้าเทียบ แท็บความถี่แบบ Spek กับแท็บความถี่เฉลี่ย (แยกจาก cmpBody.tsx BUGS ข้อ 1194) */
import type { CmpTabPg } from "./cmpTools";
import { lut } from "../draw";
import { HEAT, label, PSD_SPANS, RangeTime, tfmt } from "../common";
import { drawSpekCmp, SpekCv, Stat } from "../compareParts";
import { FZoom } from "../zoom";
import { TimeScroll } from "../lanes/TimeScroll";
import Dropdown from "../../../components/Dropdown";
import { PsdCmp } from "../PsdCmp";

/** แท็บความถี่แบบ Spek */
export function cmpSpek(pg: CmpTabPg) {
  const {
    T,
    NM,
    nyq,
    maxNyq,
    plotRef,
    t0,
    t1,
    dur,
    zoomBar,
    n,
    vrSpek,
    files,
    cmpGrab,
    OV,
    hiC,
    nameOf,
    edges,
    panT,
    cutNote,
    foot,
  } = pg;
  const heat = lut(HEAT);
  const sub = (i: number) => {
    const t = T[i]!;
    return `${t.codec}, ${t.rate.toLocaleString("en-US")} Hz${t.bits ? `, ${t.bits}-bit` : ""}${t.bitrate ? `, ${Math.round(t.bitrate / 1000).toLocaleString("en-US")} kb/s` : ""}, ${NM[i].length} channels mixed${nyq[i] !== maxNyq ? " แกนตั้งเท่ากันทุกไฟล์" : ""}`;
  };
  return (
    <div className="plot cmpplot" data-plot ref={plotRef} data-cmpview="spek">
      <div className="plothead">
        <span>
          <b>ความถี่</b>{" "}
          <span className="prange">
            ช่วง <RangeTime t0={t0} t1={t1} dur={dur} />
          </span>
        </span>
        {zoomBar}
      </div>
      <div style={{ flex: `1 0 ${n * 122}px`, display: "flex", gap: 8, minHeight: 0 }} onWheel={vrSpek.wheel}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          {files.map((p, i) => (
            <SpekCv
              key={p}
              grab={cmpGrab}
              deps={[OV[i], t0, t1, maxNyq, vrSpek.z, vrSpek.b, hiC[p]]}
              draw={(g, w, h) =>
                drawSpekCmp(
                  g,
                  w,
                  h,
                  OV[i],
                  NM[i],
                  nyq[i],
                  maxNyq,
                  t0,
                  t1,
                  nameOf(p),
                  sub(i),
                  edges[i].full ? null : edges[i].top,
                  heat,
                  HEAT,
                  vrSpek.z,
                  vrSpek.b,
                  hiC[p],
                )
              }
              data={"abcd"[i]}
            />
          ))}
        </div>
        <FZoom value={vrSpek.z} onChange={vrSpek.setZ} />
      </div>
      <TimeScroll dur={dur} t0={t0} t1={t1} left={62} right={116} onPan={panT} />
      <Stat {...cutNote} />
      {foot(null)}
    </div>
  );
}

/** หัวกราฟของแท็บความถี่เฉลี่ย ปุ่มช่องกับปุ่มช่วงที่เลือก */
function PsdHead({ pg, cmpPsdOpts }: { pg: CmpTabPg; cmpPsdOpts: [string, string][] }) {
  const { psdCh, setPsdCh, psdSpan, setPsdSpan } = pg;
  return (
    <div className="plothead">
      <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <b>ความถี่เฉลี่ย</b>
        <span className="psdch-seg">
          <div className="seg sm">
            {cmpPsdOpts.map(([k, l2]) => (
              <button
                key={k}
                type="button"
                className={psdCh === k ? "on" : ""}
                onClick={() => setPsdCh(k)}
                data-cmppsdch={k}
              >
                {l2}
              </button>
            ))}
          </div>
        </span>
        <span className="psdch-dd" data-cmppsdchdd>
          <Dropdown
            label="ช่องที่ดู"
            value={psdCh}
            onChange={setPsdCh}
            options={cmpPsdOpts.map(([value, label]) => ({ value, label }))}
          />
        </span>
      </span>
      <span className="zoombox zfix" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className="lbl">ช่วงที่เลือก</span>
        <span className="zseg">
          <div className="seg sm">
            {PSD_SPANS.map(([k, l2]) => (
              <button
                key={String(k)}
                type="button"
                className={String(psdSpan) === String(k) ? "on" : ""}
                onClick={() => setPsdSpan(k)}
                data-cmppsdspan={String(k)}
              >
                {l2}
              </button>
            ))}
          </div>
        </span>
        <span className="zdd" data-cmppsdspandd>
          <Dropdown
            label="ช่วงที่เลือก"
            value={String(psdSpan)}
            onChange={(v) => setPsdSpan(v === "all" ? "all" : Number(v))}
            options={PSD_SPANS.map(([k, l2]) => ({ value: String(k), label: l2 }))}
          />
        </span>
      </span>
    </div>
  );
}

/** แท็บความถี่เฉลี่ย */
export function cmpPsd(pg: CmpTabPg) {
  const {
    psd,
    psdKey,
    common,
    NM,
    plotRef,
    psdSpan,
    setPsdSpan,
    maxNyq,
    psdF,
    setPsdF,
    vrPsd,
    hrPsd,
    cmpGrab,
    zoomReset,
    dur,
    psdT,
    n,
    allTxt,
    foot,
  } = pg;
  const ok = psd && psd.key === psdKey;
  const cmpPsdOpts: [string, string][] = [
    ["mix", "รวมทุกช่อง"],
    ...common
      .filter((c) => c !== "LFE")
      .slice(0, 6)
      .map((c) => [c, label(NM[0], c).code] as [string, string]),
  ];
  return (
    <div className="plot cmpplot" data-plot ref={plotRef} data-cmpview="psd">
      {/* หัวกราฟแคบ ปุ่มช่องกับปุ่มช่วงที่เลือกเป็นดรอปดาวน์แบบหน้าความถี่เฉลี่ยของไฟล์เดียว (พี่กันสั่ง 13 พ.ย. 2569 "ตัวนี้เปลี่ยนเป็นดรอปดาวด้วย ถ้าจอเล็ก") */}
      <PsdHead pg={pg} cmpPsdOpts={cmpPsdOpts} />
      {ok ? (
        <PsdCmp
          list={psd.list}
          maxNyq={maxNyq}
          f={psdF}
          setF={setPsdF}
          vr={vrPsd}
          hr={hrPsd}
          grab={cmpGrab}
          onReset={() => {
            setPsdSpan("all");
            zoomReset();
          }}
        />
      ) : (
        <div className="skel" style={{ height: 300, borderRadius: 8 }} data-cmppsdwait />
      )}
      <div className="small" style={{ marginTop: 4 }}>
        {psdSpan === "all" ? `ทั้งไฟล์ ${tfmt(dur)}` : `${tfmt(psdT[0])}–${tfmt(psdT[1])} รอบกลางช่วงที่ดู`} คิดทีละไฟล์ตามลำดับ
        {ok
          ? ` และ${n === 2 ? "ทั้งสองไฟล์" : allTxt}ใช้ช่องความถี่กว้าง ${(psd.list[0].rate / psd.list[0].size).toFixed(1)} Hz เท่ากัน จึงเทียบกันได้ตรง`
          : ""}
      </div>
      {foot(null)}
    </div>
  );
}
