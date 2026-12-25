/* หน้ากราฟเสียง มุมมองความดัง (LoudView) กับซ้อนเทียบช่อง (CmpView) และคำอธิบายตารางหน้าความดัง
   แยกจาก GraphPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 1.6) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import type { Tip } from "../../lib/codecAdv";
import { tip } from "../../lib/tips";
import { type LoudPg, type LoudProps, useLoud } from "./loud/useLoud";
import { label, minus, pkTxt, RangeTime, tfmt } from "./common";
import { Crosshair, Marks } from "./lanes/Marks";
import { VBar } from "./lanes/vrange";
import { PlayHead } from "./playBar";
import { FZoom } from "./zoom";
import { Keep } from "../../components/ui";
import { IbTable } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import { SaveBtn } from "./saveImg";

/** คำอธิบายตารางหน้าความดัง (BUGS ข้อ 78 · พี่กันถาม 13 พ.ย. 2569 "เเล้วตารานี้มันบอกอะไรแฮะ") */
const TIP_LOUD_TABLE: Tip = tip("LoudView.TIP_LOUD_TABLE");

/** การ์ดตัวเลขความดังสี่ใบ */
function LoudTiles({ pg }: { pg: LoudPg }) {
  const { f1, ov, sil } = pg;
  return (
    <div className="tiles" data-graphtiles>
      <div className="tile">
        <span>ความดังรวม</span>
        <b>{f1(ov.integrated)} LUFS</b>
        <em>ทั้งไฟล์ ตามมาตรฐาน EBU R128</em>
      </div>
      <div className="tile">
        <span>ดังสุด (True Peak)</span>
        <b>{f1(ov.truePeak)} dBTP</b>
        <em>
          {(ov.truePeak ?? -99) >= 0 ? "ถึง 0 อาจมีเสียงแตก" : "ไม่ถึง 0"}
          {ov.clips.some((c) => c > 0) ? ` เสียงแตก ${ov.clips.reduce((a, b) => a + b, 0)} จุด` : ""}
        </em>
      </div>
      <div className="tile">
        <span>ช่วงความดัง</span>
        <b>{f1(ov.lra)} LU</b>
        <em>ห่างระหว่างช่วงเบากับช่วงดัง</em>
      </div>
      <div className="tile">
        <span>ช่วงเงียบผิดปกติ</span>
        <b>{sil ? `${sil} ช่วง` : "ไม่พบ"}</b>
        <em>{sil ? `แรกสุดที่ ${tfmt(ov.silences[0][0])}` : "เงียบทุกช่องเกิน 1 วินาที"}</em>
      </div>
    </div>
  );
}

/** ตารางความดังรายช่อง */
function LoudTable({ pg }: { pg: LoudPg }) {
  const { showTable, names, ov } = pg;
  return (
    <div
      className={"gtable" + (showTable ? " open" : "")}
      aria-hidden={!showTable}
      data-graphtablewrap
      onTransitionEnd={(e) => {
        if (showTable && e.propertyName === "grid-template-rows")
          e.currentTarget.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }}
    >
      <div>
        <table className="fmt" style={{ marginTop: 10 }} data-graphtable>
          <thead>
            <tr>
              <th>ช่อง</th>
              <th className="num">ดังสุด (Peak)</th>
              <th className="num">ความดังเฉลี่ย</th>
              <th className="num">เสียงแตก</th>
            </tr>
          </thead>
          <tbody>
            {names.map((c, i) => (
              <tr key={c}>
                <td>
                  <b>{label(names, c).code}</b> {label(names, c).th}
                </td>
                <td className="num">{pkTxt(ov.peaks[i])}</td>
                <td className="num">{pkTxt(ov.rms[i])}</td>
                <td className="num">{ov.clips[i] ? `${ov.clips[i]} จุด` : "ไม่พบ"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LoudView(pg: LoudProps) {
  const {
    head,
    scroller,
    ov,
    th,
    t0,
    t1,
    names,
    marks,
    zoomBox,
    at,
    live,
    setHover,
    showTable,
    setShowTable,
    save,
    plotRef,
  } = pg;
  const v = { ...pg, ...useLoud(pg) };
  const { X0, pick, vr, ref, box, setBox, grab } = v;
  return (
    <div className="plot" data-plot ref={plotRef as React.RefObject<HTMLDivElement>}>
      <div className="plotstick">
        <LoudTiles pg={v} />
        <div className="plothead">
          <span>
            <b>ความดัง</b>{" "}
            <span className="prange">
              ช่วง <RangeTime t0={t0} t1={t1} dur={ov.duration} />
            </span>
          </span>
          {head}
          {zoomBox}
        </div>
      </div>
      <div style={{ flex: "1 0 200px", display: "flex", gap: 8, minHeight: 0 }}>
        <div
          className={grab.cls}
          style={{ position: "relative", flex: 1, minWidth: 0 }}
          ref={setBox}
          onWheel={vr.wheel}
          {...grab.props}
          onPointerMove={(e) => {
            if (grab.move(e)) return;
            const r = e.currentTarget.getBoundingClientRect(),
              W = r.width - X0 - 4,
              x = e.clientX - r.left - X0;
            if (x >= 0 && x <= W) setHover(t0 + (x / W) * (t1 - t0));
          }}
          onPointerLeave={() => setHover(null)}
          data-loudbox
        >
          <canvas className="cv fillcv" ref={ref} />
          <Marks marks={marks} t0={t0} t1={t1} left={X0} right={4} inline />
          <PlayHead t0={t0} t1={t1} left={X0} right={4} />
          {live && (
            <Crosshair
              box={box}
              left={X0}
              right={4}
              t0={t0}
              t1={t1}
              at={at}
              rows={[{ v: minus(pick(at).toFixed(1)) + " LUFS", k: "ทุกช่องรวม" }]}
            />
          )}
          <VBar v={vr} right={6} />
        </div>
        <FZoom value={vr.z} onChange={vr.setZ} />
      </div>
      {scroller?.(X0, 34)}
      <div className="sub">ดังสุดแต่ละช่อง</div>
      <div className="pbars">
        {names.map((c, i) => (
          <FragmentBar
            key={c}
            code={label(names, c).code}
            th={label(names, c).th}
            w={Math.max(ov.peaks[i] <= -119 ? 0 : 2, ((ov.peaks[i] + 48) / 48) * 100)}
            color={th.rms}
            v={pkTxt(ov.peaks[i])}
          />
        ))}
      </div>
      <div className="agfoot">
        <div className="lg">
          <span>
            <i style={{ background: th.peak }} />
            ความดัง
          </span>
          <span>
            <span className="ln" style={{ background: th.rms }} />
            เส้นความดัง
          </span>
          <span>
            <span className="ln" style={{ background: "#8a6474" }} />
            เส้นอ้างอิง
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-expanded={showTable}
            onClick={() => setShowTable(!showTable)}
            data-table
          >
            <Keep icon={<IbTable size={15} />} all={["ซ่อนตาราง", "ดูเป็นตาราง"]}>
              {showTable ? "ซ่อนตาราง" : "ดูเป็นตาราง"}
            </Keep>
          </button>
          <InfoTip title="ตารางความดังทั้งไฟล์" tip={TIP_LOUD_TABLE} />
          <SaveBtn onClick={save} />
        </div>
      </div>
      {/* ตารางกางลงหุบขึ้นแบบค่อย ๆ เลื่อน เดิมโผล่ทันที (BUGS ข้อ 78 · พี่กันสั่ง 13 พ.ย. 2569 "ตอนตารางมันเด้งมา ขออนิเมชั่นลื่นๆ") · หุบอยู่ไม่ให้กดหรืออ่านจากโปรแกรมอ่านจอ */}
      <LoudTable pg={v} />
    </div>
  );
}
function FragmentBar({ code, th, w, color, v }: { code: string; th: string; w: number; color: string; v: string }) {
  return (
    <>
      <div className="small" style={{ color: "var(--txt2)" }}>
        <b style={{ color: "var(--txt)" }}>{code}</b> {th}
      </div>
      <div className="bt">
        <i style={{ width: `${w}%`, background: color }} />
      </div>
      <div className="v">{v}</div>
    </>
  );
}
