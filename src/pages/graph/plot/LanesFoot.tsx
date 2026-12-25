/* แถบล่างของรูปคลื่นกับความถี่ทุกช่อง (แยกจาก graphPlot.tsx BUGS ข้อ 1194) */
import { MoveVertical as LuMoveVertical } from "lucide-react";
import type { PlotPg } from "./plotTools";
import InfoTip from "../../../components/InfoTip";
import { PEAK_RMS_TIP, Swatch } from "../graphPrefs";
import { RAINBOW, tfmt } from "../common";
import { IbPlay, Swap } from "../../../components/icons";
import { vzTxt } from "../zoom";
import { FixedTime } from "../../../components/ui";
import { SaveBtn } from "../saveImg";

/** แถบล่างของรูปคลื่นกับความถี่ทุกช่อง */
export function LanesFoot({ pg }: { pg: PlotPg }) {
  const { view, prefs, th, marks, t, seg, setPref, VZ_W, vz, setVz, play, at, dur, saveImage } = pg;
  return (
    <div className="agfoot">
      {view === "wave" ? (
        // ทั้งสามแบบ (รูปคลื่น แท่ง เต็มช่อง) โครงเดียวกัน แถวบนป้ายสีกับปุ่ม ⓘ แถวล่างหมายเหตุบรรทัดเดียว สูงเท่ากันทุกแบบ สลับแบบแล้วกราฟไม่ขยับ
        // (พี่กันสั่ง 11 พ.ย. 2569 "เเถบข้างล่างนี้ สามกราฟ ทำห้มันเหมือนกัน เเล้ว fiix" · เดิมแบบแท่งไม่มี ⓘ ไม่มีหมายเหตุ แถบเตี้ยกว่า 49 จุด)
        <div className="lg wavelg" data-wavelg>
          <div className="lgrow">
            {prefs.style === "bars" ? (
              <span>
                <svg
                  width="22"
                  height="14"
                  viewBox="0 0 22 14"
                  style={{ verticalAlign: -2, marginRight: 5 }}
                  aria-hidden="true"
                >
                  <rect width="22" height="14" rx="3" fill={th.lane} stroke={th.peak} />
                  <rect x="4" y="5" width="2" height="4" rx="1" fill={th.rms} />
                  <rect x="8" y="2" width="2" height="10" rx="1" fill={th.rms} />
                  <rect x="12" y="4" width="2" height="6" rx="1" fill={th.rms} />
                  <rect x="16" y="3" width="2" height="8" rx="1" fill={th.rms} />
                </svg>
                ความสูงแท่ง คือดังสุด (Peak)
              </span>
            ) : (
              <>
                <span>
                  <i style={{ background: th.rms }} />
                  ดังสุด (Peak)
                </span>
                {prefs.style !== "real" && (
                  <span>
                    <i style={{ background: th.ramp[5] }} />
                    ดังเฉลี่ย (RMS)
                  </span>
                )}
              </>
            )}
            <InfoTip title="ดังสุดกับดังเฉลี่ย" tip={PEAK_RMS_TIP} />
            {marks.length > 0 && (
              <span style={{ color: "#b03535" }}>
                <i style={{ background: "rgba(208,59,59,.25)", border: "1px solid rgba(208,59,59,.75)" }} />
                จุดเสีย
              </span>
            )}
          </div>
          {(() => {
            const note =
              prefs.style === "bars"
                ? "แบบแท่ง หนึ่งแท่งคือช่วงเวลาสั้น ๆ หนึ่งช่วง และตัวเลขซ้ายคือความสูงคลื่น 1.0 เต็มสเกล"
                : `${prefs.style === "real" ? "หน้าตาแบบโปรแกรม Audacity" : "แบบตามโปรแกรม Audacity"} ตัวเลขซ้ายคือความสูงคลื่น 1.0 เต็มสเกล`;
            return (
              <div className="small lgnote" title={note} data-audnote>
                {note}
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="speclegend">
          <span className="nw">−120 dB</span>
          <span
            className="rampbar"
            style={{
              background: `linear-gradient(90deg,${(prefs.cmap === "rainbow" ? RAINBOW : th.ramp).join(",")})`,
            }}
          />
          <span className="nw">0 dB</span>
          <span className="nw" style={{ marginLeft: 6 }}>
            20 Hz ถึง {Math.round((t?.rate ?? 48000) / 2000)} kHz
          </span>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {view === "spec" &&
          seg<"theme" | "rainbow">(
            [
              [
                "theme",
                <>
                  <Swatch ramp={th.ramp} />
                  สีตามชุด
                </>,
              ],
              [
                "rainbow",
                <>
                  <Swatch ramp={RAINBOW} />
                  สีรุ้ง
                </>,
              ],
            ],
            prefs.cmap,
            (v) => setPref("cmap", v),
            "data-cmap",
          )}
        {/* ขยายแนวตั้งอยู่แถวล่าง (เดิมอยู่แถวปุ่มบน ชุดสีตกบรรทัดที่สอง เจอตอนตรวจภาพ) */}
        {view === "wave" && VZ_W > 0 && (
          <>
            <span className="lbl vzlbl" title="ขยายแนวตั้ง">
              <Swap
                L={LuMoveVertical}
                c={
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4" />
                  </svg>
                }
              />
              <span className="vzlbl-t">ขยายแนวตั้ง</span>
            </span>
            {seg<number>(
              [
                [1, "1×"],
                [2, "2×"],
                [4, "4×"],
              ],
              vz,
              setVz,
              "data-vz",
            )}
            <span className="vzval" data-vzval title="ลากแถบแนวตั้งขวามือรูปคลื่น ขึ้นยืด ลงบีบ">
              {vzTxt(vz)}
            </span>
          </>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={play} data-graphplay>
          <IbPlay size={15} />
          <span>
            เปิดเล่นที่ <FixedTime t={tfmt(at)} longest={tfmt(dur)} />
          </span>
        </button>
        <SaveBtn onClick={saveImage} />
      </div>
    </div>
  );
}
