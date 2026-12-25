/* แถบไฟล์กับแถวตัวเลือก วิธีคิด สเกล ความละเอียด แบบแท่ง ชุดสี
   แยกจาก BitratePage.tsx (คอมโพเนนต์ BitrateModern) ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 3) เนื้อโค้ดยกมาทั้งก้อน */
import type { BrOpenCtx } from "./brCtx";
import { BrColors, BrTop } from "./BrTop";
import Dropdown from "../../components/Dropdown";
import { BV_LINES, MODES, TIP_MODE, TIP_RES, TIP_SCALE } from "./common";
import { Seg } from "../../components/ui";
import InfoTip from "../../components/InfoTip";
import bvIcon from "../../assets/thanks/bitrateviewer.ico";
import FullBtn from "../../components/FullBtn";

export default function BrControls({ pg }: { pg: BrOpenCtx }) {
  const {
    audio,
    audioWhy,
    ctlCompact,
    ctlRef,
    custom,
    info,
    lines,
    mode,
    onClassic,
    pal,
    res,
    resOpts,
    resShow,
    resSizes,
    scale,
    setLines,
    setMode,
    setRes,
    setScale,
    track,
  } = pg;
  const path = pg.path!;
  return (
    <>
      {/* แถบไฟล์กับแถวตัวเลือก มีเส้นแบ่งใต้แถบ แบบหน้ากราฟเสียง (พี่กันบอก 10 พ.ย. 2569 "เส้นแบ่ง") */}
      <div className="brn-top">
        <BrTop pg={pg} path={path} />

        {/* แถวไม่พอ ปุ่มแถววิธีคิดกับสเกลเปลี่ยนเป็นดรอปดาวน์ วัดจากที่ว่างจริง ไม่ใช้เลขตายตัว (กฎ CLAUDE.md · บทเรียน BUGS ข้อ 76) */}
        <div
          className={"agctl brn-ctl" + (ctlCompact ? " compact" : "")}
          ref={ctlRef}
          data-brnctl={ctlCompact ? "compact" : "full"}
        >
          <span className="lbl">วิธีคิด</span>
          {ctlCompact ? (
            <span data-brnmodedd>
              <Dropdown
                label="วิธีคิดบิตเรต"
                value={mode}
                onChange={setMode}
                options={MODES.map((m) => ({ value: m.value, label: m.label }))}
                disabled={audio ? audioWhy : undefined}
              />
            </span>
          ) : (
            <Seg
              label="วิธีคิดบิตเรต"
              value={mode}
              onChange={setMode}
              options={MODES.map((m) => ({ value: m.value, label: m.label }))}
              disabledReason={audio ? audioWhy : undefined}
            />
          )}
          <InfoTip title="วิธีคิดบิตเรต" tip={TIP_MODE} />
          <span className="brn-sep" />
          <span className="lbl always">แท่งละ</span>
          <span data-brnres>
            <Dropdown
              label="ความละเอียดแท่ง"
              value={res}
              onChange={setRes}
              options={resOpts}
              display={resShow}
              sizes={resSizes}
              disabled={
                mode !== "sec"
                  ? `ความละเอียดใช้กับวิธีคิดต่อวินาทีเท่านั้น วิธีที่เลือกอยู่แบ่งแท่งละหนึ่ง${mode === "frm" ? "เฟรม" : " GOP"}`
                  : undefined
              }
            />
          </span>
          <InfoTip title="ความละเอียดแท่ง" tip={TIP_RES} />
          <span className="brn-sep" />
          <span className="lbl">สเกล</span>
          {ctlCompact ? (
            <span data-brnscaledd>
              <Dropdown
                label="ความสูงของกราฟ"
                value={scale}
                onChange={setScale}
                options={[
                  { value: "ceil", label: "ตามเพดาน" },
                  { value: "data", label: "ตามข้อมูล" },
                ]}
              />
            </span>
          ) : (
            <Seg
              label="ความสูงของกราฟ"
              value={scale}
              onChange={setScale}
              options={[
                { value: "ceil", label: "ตามเพดาน" },
                { value: "data", label: "ตามข้อมูล" },
              ]}
            />
          )}
          <InfoTip title="ความสูงของกราฟ" tip={TIP_SCALE} />
          <span className="brn-sep" />
          <span className="lbl">เส้น</span>
          <div className="seg brn-multi" role="group" aria-label="เส้นแนวนอนบนกราฟ">
            {(
              [
                ["avg", "ค่าเฉลี่ย"],
                ["max", "สูงสุด"],
                ["min", "ต่ำสุด"],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                className={lines[k] ? "on" : ""}
                aria-pressed={lines[k]}
                onClick={() => setLines((x) => ({ ...x, [k]: !x[k] }))}
                data-brnline={k}
              >
                <i
                  className={"brn-dot " + k}
                  data-keepcolor
                  style={
                    pal === "bv"
                      ? {
                          background:
                            k === "avg"
                              ? BV_LINES.avg
                              : `repeating-linear-gradient(90deg, ${BV_LINES[k]} 0 4px, transparent 4px 7px)`,
                        }
                      : pal === "custom" && k === "avg"
                        ? { background: custom }
                        : undefined
                  }
                />
                {l}
              </button>
            ))}
          </div>
          {/* ชุดสีกราฟ วงกลมในแถวตัวเลือกฝั่งขวา แบบหน้ากราฟเสียง (BUGS ข้อ 37 ข้อ 42 · พี่กันสั่ง 13 พ.ย. 2569 "เอาวงกลมสี เอาออกไปข้างนอกกราฟ ห้เหมือนจุดอื่น") */}
          <BrColors pg={pg} />
          <button
            type="button"
            className="btn btn-ghost btn-sm brn-classic"
            onClick={() => onClassic?.(path, info?.track ?? track)}
            title="สลับไปหน้าตาแบบโปรแกรม Bitrate Viewer เดิม ไฟล์กับแทร็กนี้ตามไปด้วย"
            data-brnclassic
          >
            <img src={bvIcon} alt="" width={16} height={16} style={{ display: "block", flex: "none" }} />
            แบบ Bitrate Viewer
          </button>
          <FullBtn />
        </div>
      </div>
    </>
  );
}
