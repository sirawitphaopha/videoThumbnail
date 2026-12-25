/* ส่วนของหน้าความถี่เฉลี่ย หัว แถวค่า ผลตรวจ แถบล่าง (แยกจาก PsdView.tsx BUGS ข้อ 1194) */
import { Info as LuInfo } from "lucide-react";
import type { P0 } from "../psdCtx";
import { usePsdDraw } from "../usePsdDraw";
import Dropdown from "../../../components/Dropdown";
import { Overview } from "../lanes/Overview";
import { minus, noteOf, spanDigits, tfmt, tfmtD, WARN } from "../common";
import InfoTip from "../../../components/InfoTip";
import { MS_TIP, PSD_TIPS } from "../psdShared";
import { IbSave, Swap } from "../../../components/icons";
import { Switch } from "../../../components/ui";
import { SaveBtn } from "../saveImg";

export type PsdPg = P0 & ReturnType<typeof usePsdDraw>;
/** หัวกราฟ ปุ่มช่องกับช่วงที่เลือก */
export function PsdHead({ pg }: { pg: PsdPg }) {
  const { opts, psdCh, setPsdCh, hzoomBox, zoomBox, resetBtn, ov, th, t0, t1, onPick, scroller } = pg;
  return (
    <div className="plotstick">
      {/* แถบซูมแกนความถี่อยู่แถวบนเหมือนมุมมองอื่น · แถวไม่พอ ปุ่มช่องเป็นดรอปดาวน์ (BUGS ข้อ 15 พี่กัน "ทำไม … ปุ่มซูมเเนวนอนไปอยุ่ด้านล่าง" · "ถ้าไม่พอ ไปเปลี่ยนตามรูป ให้เป็นดรอปดาว") */}
      <div className="plothead">
        <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <b>ความถี่เฉลี่ย</b>
          <span className="psdch-seg">
            <div className="seg sm">
              {opts.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  className={psdCh === k ? "on" : ""}
                  onClick={() => setPsdCh(k)}
                  data-psdch={k}
                >
                  {l}
                </button>
              ))}
            </div>
          </span>
          <span className="psdch-dd" data-psdchdd>
            <Dropdown
              label="ช่องที่ดู"
              value={psdCh}
              onChange={setPsdCh}
              options={opts.map(([value, l]) => ({ value, label: l }))}
            />
          </span>
        </span>
        <span
          className="psdright"
          style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "flex-end", minWidth: 0 }}
        >
          {hzoomBox}
          <span className="fsep" aria-hidden="true" />
          {zoomBox}
          <span className="fsep" aria-hidden="true" />
          {resetBtn}
        </span>
      </div>
      <Overview
        ov={ov}
        th={th}
        t0={t0}
        t1={t1}
        onPick={onPick}
        left={52}
        caption={
          t1 - t0 >= ov.duration - 0.01
            ? `เฉลี่ยทั้งไฟล์ ${tfmt(ov.duration)}`
            : `ช่วงที่เอามาเฉลี่ย ${tfmtD(t0, spanDigits(t1 - t0))}–${tfmtD(t1, spanDigits(t1 - t0))}`
        }
      />
      {scroller?.(52, 0)}
    </div>
  );
}

/** แถวค่าตรงที่ชี้กับป้ายสีเส้น */
export function PsdRead({ pg }: { pg: PsdPg }) {
  const { series, off, shown, setOff, psd, f, hzTxt, cur, valAt, pk } = pg;
  return (
    <div className="psdread" data-psdreadout>
      {/* ป้ายสีเส้นย้ายมาแทนที่แถบซูมเดิม ปุ่มเล็กลง ยังกดซ่อนแสดงเส้นได้ (BUGS ข้อ 19 พี่กัน "งั้นย้ายไปเเทนที่เเถบซูมเเนวนอน" · "อ๋อ มันคือปุ่มกด") · ⓘ อธิบาย M S (ข้อ 21) */}
      {series.length > 1 && (
        <span className="psdlg" style={{ order: 9, marginLeft: "auto" }} data-psdlegend>
          {series.map((sr) => {
            const on = !off.includes(sr.key),
              last = on && shown.length === 1;
            return (
              <button
                key={sr.key}
                type="button"
                className={"psdk" + (on ? " on" : "")}
                aria-pressed={on}
                aria-disabled={last || undefined}
                title={last ? "ต้องเหลืออย่างน้อยหนึ่งเส้น" : on ? `กดเพื่อซ่อน ${sr.long}` : `กดเพื่อแสดง ${sr.long}`}
                data-psdkey={sr.key}
                onClick={() => {
                  if (!last) setOff((o) => (on ? [...o, sr.key] : o.filter((k) => k !== sr.key)));
                }}
              >
                <i style={on ? { background: sr.color, borderColor: sr.color } : { borderColor: sr.color }} />
                {sr.long}
              </button>
            );
          })}
          {series.some((sr) => sr.key === "M") && <InfoTip title="M กับ S คืออะไร" tip={MS_TIP} />}
        </span>
      )}
      <span className="lbl">ตำแหน่งชี้</span>
      <span className="psdbox" data-psdcursor>
        {psd && f == null
          ? "ชี้ที่กราฟเพื่อดูค่า"
          : psd
            ? `${hzTxt(cur)} (${noteOf(cur)}) = ${shown.map((s) => (series.length > 1 ? s.name + " " : "") + minus(Math.round(valAt(s.d, cur)).toString()) + " dB").join(", ")}`
            : "—"}
      </span>
      <span className="lbl">ยอดใกล้สุด</span>
      <span className="psdbox" data-psdpeak>
        {pk ? `${hzTxt(pk[0])} (${noteOf(pk[0])}) = ${minus(pk[1].toFixed(1))} dB` : "—"}
      </span>
    </div>
  );
}

/** ผลตรวจที่ได้จากกราฟ */
export function PsdChecks({ pg }: { pg: PsdPg }) {
  const { psd, topF, checks } = pg;
  return (
    <>
      {psd && (
        <div className="psdchecks" data-psdchecks data-top={Math.round(topF)}>
          {checks.map((c) => (
            <div key={c.k} className={"stat " + (c.warn ? "warn" : "info") + (c.d ? "" : " slim")} data-psdcheck={c.k}>
              {c.warn ? (
                WARN
              ) : (
                <Swap
                  L={LuInfo}
                  c={
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 11v6M12 7.5v.5" />
                    </svg>
                  }
                />
              )}
              <div className="psdck-txt" title={c.d ? `${c.b} ${c.d}` : c.b}>
                <b>{c.b}</b>
                {c.d && <span> {c.d}</span>}
              </div>
              <InfoTip title={c.title} tip={c.tip} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** แถบล่าง ตัวเลือกของกราฟ */
export function PsdFoot({ pg }: { pg: PsdPg }) {
  const { psdLog, setPsdLog, psdSize, setPsdSize, range, setRange, grids, setGrids, fill, setFill, exportCsv, save } =
    pg;
  return (
    <div className="agfoot">
      <div
        className="psdopts"
        style={{ display: "flex", alignItems: "center", columnGap: 14, rowGap: 6, flexWrap: "wrap" }}
      >
        <span className="psdopt">
          <span className="lbl">แกนความถี่</span>
          <InfoTip title="แกนความถี่" tip={PSD_TIPS.axis} />
          <div className="seg sm">
            <button type="button" className={psdLog ? "on" : ""} onClick={() => setPsdLog(true)} data-psdaxis="log">
              Log
            </button>
            <button type="button" className={!psdLog ? "on" : ""} onClick={() => setPsdLog(false)} data-psdaxis="lin">
              Linear
            </button>
          </div>
        </span>
        <span className="psdopt">
          <span data-psdsize title="ยิ่งมากยิ่งแยกความถี่ละเอียด แต่ช้าลง">
            <Dropdown
              label="ความละเอียด"
              value={String(psdSize)}
              onChange={(v) => setPsdSize(Number(v))}
              options={[1024, 4096, 16384].map((n) => ({
                value: String(n),
                label: `ความละเอียด ${n.toLocaleString("en-US")}`,
              }))}
            />
          </span>
          <InfoTip title="ความละเอียด" tip={PSD_TIPS.size} />
        </span>
        <span className="psdopt">
          <span className="lbl">ช่วง</span>
          <div className="seg sm">
            {[60, 90, 120].map((r) => (
              <button
                key={r}
                type="button"
                className={range === r ? "on" : ""}
                onClick={() => setRange(r)}
                data-psdrange={r}
              >
                {r} dB
              </button>
            ))}
          </div>
          <InfoTip title="ช่วง dB" tip={PSD_TIPS.range} />
        </span>
        <span className="psdopt">
          <span className="lbl">เส้นตาราง</span>
          <span data-psdgrid style={{ display: "inline-flex" }}>
            <Switch on={grids} onChange={setGrids} label="เส้นตาราง" />
          </span>
          <InfoTip title="เส้นตาราง" tip={PSD_TIPS.grid} />
        </span>
        <span className="psdopt">
          <span className="lbl">สีทึบใต้เส้น</span>
          <span data-psdfill style={{ display: "inline-flex" }}>
            <Switch on={fill} onChange={setFill} label="สีทึบใต้เส้น" />
          </span>
          <InfoTip title="สีทึบใต้เส้น" tip={PSD_TIPS.fill} />
        </span>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv}>
          <IbSave size={15} />
          ส่งออกเป็นตาราง
        </button>
        <SaveBtn onClick={save} />
      </div>
    </div>
  );
}
