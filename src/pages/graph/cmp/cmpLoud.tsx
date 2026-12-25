/* หน้าเทียบ แท็บความดัง (แยกจาก cmpBody.tsx BUGS ข้อ 1194) */
import type { CmpTabPg } from "./cmpTools";
import { CmpChart, f1, FILE_C, loudPts, Stat } from "../compareParts";
import { CONV, LABELS, Who } from "../cmpLabels";
import { RangeTime } from "../common";
import { VBar } from "../lanes/vrange";
import { FZoom } from "../zoom";
import { TimeScroll } from "../lanes/TimeScroll";

/** แท็บความดัง */
export function cmpLoud(pg: CmpTabPg) {
  const { others, OV, allTxt, plotRef, t0, t1, dur, zoomBar, vrLoud, cmpGrab, filesKey, panT, n, foot } = pg;
  const hot = others.find((i) => (OV[i].truePeak ?? -99) >= 0);
  const rows: { k: string; v: string[]; note: string; bad: boolean[] }[] = [
    { k: "ความดังรวม", v: OV.map((o) => `${f1(o.integrated)} LUFS`), note: "ทั้งไฟล์ ตามมาตรฐาน EBU R128", bad: [] },
    {
      k: "ดังสุด (True Peak)",
      v: OV.map((o, i) => `${i && (o.truePeak ?? -99) > 0 ? "+" : ""}${f1(o.truePeak)} dBTP`),
      note: hot != null ? LABELS[hot] + "ถึงหรือเกิน 0" : `ไม่ถึง 0 ${allTxt}`,
      bad: OV.map((o, i) => i > 0 && (o.truePeak ?? -99) >= 0),
    },
    { k: "ช่วงความดัง", v: OV.map((o) => `${f1(o.lra)} LU`), note: "ห่างระหว่างช่วงเบากับช่วงดัง", bad: [] },
    {
      k: "ช่วงเงียบผิดปกติ",
      v: OV.map((o) => (o.silences.length ? `${o.silences.length} ช่วง` : "ไม่พบ")),
      note: "เงียบทุกช่องเกิน 1 วินาที",
      bad: OV.map((o, i) => i > 0 && o.silences.length > OV[0].silences.length),
    },
  ];
  const luDiffs = others.map((i) => Math.abs((OV[i].integrated ?? 0) - (OV[0].integrated ?? 0)));
  return (
    <div className="plot cmpplot" data-plot ref={plotRef} data-cmpview="loud">
      <div className="plotstick">
        <div className="tiles" data-cmptiles>
          {rows.map((r) => (
            <div className="tile cmptile" key={r.k}>
              <span>{r.k}</span>
              {r.v.map((x, i) => (
                <div className="tv" key={i}>
                  <Who i={i} />
                  <b style={r.bad[i] ? { color: "var(--bad-ink)" } : undefined}>{x}</b>
                </div>
              ))}
              <em>{r.note}</em>
            </div>
          ))}
        </div>
        <div className="plothead">
          <span>
            <b>ความดังตลอดไฟล์</b>{" "}
            <span className="prange">
              ช่วง <RangeTime t0={t0} t1={t1} dur={dur} />
            </span>
          </span>
          {zoomBar}
        </div>
      </div>
      <div style={{ flex: "1 0 110px", display: "flex", gap: 8, minHeight: 0 }} onWheel={vrLoud.wheel}>
        <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex" }}>
          <CmpChart
            key="loud"
            vr={vrLoud}
            grab={cmpGrab}
            fill
            height={110}
            deps={[filesKey, t0, t1]}
            lo={-60}
            hi={0}
            step={10}
            unit="LUFS"
            ref23
            series={(w) => OV.map((o, i) => [loudPts(o, t0, t1, w), FILE_C[i]] as [Float32Array, string])}
          />
          <VBar v={vrLoud} right={8} />
        </div>
        <FZoom value={vrLoud.z} onChange={vrLoud.setZ} />
      </div>
      <TimeScroll dur={dur} t0={t0} t1={t1} left={44} right={34} onPan={panT} />
      {hot != null ? (
        <Stat
          kind="warn"
          b={`ดังสุดของ${LABELS[hot]} ${(OV[hot].truePeak ?? 0) > 0 ? "+" : ""}${f1(OV[hot].truePeak)} dBTP ถึงหรือเกิน 0`}
          d={
            CONV
              ? "เครื่องเล่นบางตัวเสียงแตกช่วงที่ดังสุด ให้ตั้ง Gain −1 dB ในแผงตั้งค่าเสียงแล้วแปลงใหม่"
              : "เครื่องเล่นบางตัวเสียงแตกช่วงที่ดังสุด"
          }
        />
      ) : (
        <Stat
          kind="info"
          b={
            n === 2
              ? `ความดังรวมต่างกัน ${luDiffs[0].toFixed(1)} LU`
              : `ความดังรวมต่างจาก${LABELS[0]}มากสุด ${Math.max(...luDiffs).toFixed(1)} LU`
          }
          d={`เส้นแทบทับกันแปลว่าความดังไม่เปลี่ยน และต่างกันไม่ถึง 1 LU หูแยกไม่ออก`}
        />
      )}
      {foot(
        <span>
          <span className="ln" style={{ background: "#8a6474" }} />
          เส้นอ้างอิง −23 LUFS
        </span>,
      )}
    </div>
  );
}
