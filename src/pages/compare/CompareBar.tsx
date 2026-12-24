/* แถบปุ่มเหนือภาพ แบบที่ดู เฟรมไหนจากกี่เฟรม และซูม (แผน encode ชั้น 4.1) · เต็มจอแล้วแถบนี้ซ่อน ชี้ขอบบนจึงแสดง */
import InfoTip from "../../components/InfoTip";
import {
  IbBack,
  IbFrameNext,
  IbFramePrev,
  IbNext,
  IbZoomIn,
  IbZoomOut,
  IcCollapse,
  IcExpand,
} from "../../components/icons";
import { IcFit, IcReal } from "../../components/icons/encode";
import { FixedTime } from "../../components/ui";
import { setFull, useFullscreen } from "../../lib/fullscreen";
import { keyLabel } from "../../lib/keymap";
import { tip } from "../../lib/tips";
import { clock } from "../framegrab/grabCalc";
import { IcDiff, IcPixels } from "./compareIcons";
import { MODES } from "./compareMarks";
import type { ComparePg } from "./ComparePage";
import ScoreButton from "./score/ScoreButton";
import type { Mode } from "./useShots";

const LOOK_TIP = tip("compare.LOOK");
/** ชื่อปุ่มกับคีย์ลัด ไม่ได้ตั้งคีย์ไว้ขึ้นแต่ชื่อ */
const keyed = (text: string, id: string) => (keyLabel(id) ? `${text} (${keyLabel(id)})` : text);

type ToolProps = {
  mark: Record<`data-${string}`, string>;
  label: string;
  title?: string;
  /** เหตุผลที่กดไม่ได้ */
  off?: string | false;
  on?: boolean;
  go: () => void;
  children: React.ReactNode;
};
/** ปุ่มไอคอนล้วน ชื่ออยู่ตอนชี้ */
function Tool({ mark, label, title = label, off, on, go, children }: ToolProps) {
  return (
    <button
      type="button"
      className={"icon-btn" + (off ? " off" : "") + (on ? " on" : "")}
      aria-label={label}
      aria-disabled={!!off || undefined}
      aria-pressed={on}
      title={off || title}
      onClick={() => !off && go()}
      {...mark}
    >
      {children}
    </button>
  );
}

export default function CompareBar({ pg }: { pg: ComparePg }) {
  const { cmp, modes, look } = pg,
    { doc, index } = cmp,
    alone = doc.files.length < 2 && "เพิ่มอีกไฟล์ก่อน จึงเทียบได้",
    [full] = useFullscreen();
  return (
    <div className="cmp-bar">
      <div className="cmp-grp">
        <div className="seg sm" role="group" aria-label="แบบที่ดู">
          {(Object.keys(MODES) as Mode[]).map((m) => {
            const { name, Mark, about } = MODES[m];
            return (
              <button
                key={m}
                type="button"
                className={(modes.mode === m ? "on" : "") + (alone && m !== "one" ? " off" : "")}
                aria-pressed={modes.mode === m}
                aria-disabled={(!!alone && m !== "one") || undefined}
                title={(m !== "one" && alone) || about}
                onClick={() => (m === "one" || !alone) && modes.setMode(m)}
                data-cmp-mode={m}
              >
                <Mark size={14} />
                {name}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className={"btn btn-sm " + (alone ? "btn-wait" : modes.gain ? "btn-ok" : "btn-ghost")}
          aria-pressed={!!modes.gain}
          aria-disabled={!!alone || undefined}
          title={alone || keyed("แสดงเฉพาะจุดที่ต่างจากต้นฉบับ ขยายให้เห็นชัด", "cmp.diff")}
          onClick={() => !alone && modes.toggleDiff()}
          data-cmp-diff={modes.gain || ""}
        >
          <IcDiff size={14} />
          จุดต่าง
        </button>
        <ScoreButton score={pg.score} />
      </div>
      <div className="cmp-grp cmp-where">
        <Tool
          mark={{ "data-cmp-go": "prev" }}
          label="เฟรมก่อนหน้าในรายการ"
          title={keyed("เฟรมก่อนหน้าในรายการ", "cmp.frame-prev")}
          off={!pg.before && "ไม่มีเฟรมก่อนหน้านี้ในรายการ"}
          go={() => pg.before && cmp.go(pg.before.at)}
        >
          <IbBack size={16} />
        </Tool>
        <Tool
          mark={{ "data-cmp-step": "-1" }}
          label="ถอยหนึ่งเฟรมทุกไฟล์"
          title={keyed("ถอยหนึ่งเฟรมพร้อมกันทุกไฟล์", "cmp.step-prev")}
          off={!doc.at && "อยู่ต้นเรื่องแล้ว"}
          go={() => pg.step(-1)}
        >
          <IbFramePrev size={15} />
        </Tool>
        <span className="cmp-at" data-cmp-at={doc.at ?? ""}>
          <b data-cmp-place>
            {index >= 0 ? `เฟรม ${index + 1} จาก ${doc.frames.length}` : doc.frames.length ? "อยู่นอกรายการ" : "–"}
          </b>
          <FixedTime t={clock((doc.at ?? 0) * 1000)} longest="0:00:00.000" />
        </span>
        <Tool
          mark={{ "data-cmp-step": "1" }}
          label="เดินหน้าหนึ่งเฟรมทุกไฟล์"
          title={keyed("เดินหน้าหนึ่งเฟรมพร้อมกันทุกไฟล์", "cmp.step-next")}
          go={() => pg.step(1)}
        >
          <IbFrameNext size={15} />
        </Tool>
        <Tool
          mark={{ "data-cmp-go": "next" }}
          label="เฟรมถัดไปในรายการ"
          title={keyed("เฟรมถัดไปในรายการ", "cmp.frame-next")}
          off={!pg.after && "ไม่มีเฟรมต่อจากนี้ในรายการ"}
          go={() => pg.after && cmp.go(pg.after.at)}
        >
          <IbNext size={16} />
        </Tool>
      </div>
      <div className="cmp-grp cmp-look">
        <span className="cmp-pct" data-cmp-pct>
          {Math.round(look.scale * 100)}%
        </span>
        <Tool mark={{ "data-cmp-zoom": "out" }} label="ซูมออก" go={look.zoomOut}>
          <IbZoomOut size={15} />
        </Tool>
        <Tool mark={{ "data-cmp-zoom": "in" }} label="ซูมเข้า" go={look.zoomIn}>
          <IbZoomIn size={15} />
        </Tool>
        <Tool
          mark={{ "data-cmp-zoom": "fit" }}
          label="พอดีจอ"
          title={keyed("พอดีจอ", "cmp.fit")}
          on={look.fitted}
          go={look.toFit}
        >
          <IcFit size={15} />
        </Tool>
        <Tool
          mark={{ "data-cmp-zoom": "real" }}
          label="100% หนึ่งจุดภาพต่อหนึ่งจุดของจอ"
          title={keyed("100% หนึ่งจุดภาพต่อหนึ่งจุดของจอ", "cmp.real")}
          on={look.real}
          go={look.toReal}
        >
          <IcReal size={15} />
        </Tool>
        <Tool
          mark={{ "data-cmp-smooth": look.smooth ? "on" : "" }}
          label="เกลี่ยพิกเซลตอนขยาย"
          title={keyed(
            look.smooth ? "เกลี่ยพิกเซลตอนขยายอยู่ กดเพื่อเห็นเป็นจุดจริง" : "เห็นจุดภาพจริงตอนขยาย กดเพื่อเกลี่ยให้เนียน",
            "cmp.smooth",
          )}
          on={look.smooth}
          go={look.toggleSmooth}
        >
          <IcPixels size={15} />
        </Tool>
        <Tool
          mark={{ "data-cmp-full": full ? "on" : "" }}
          label={full ? "ออกจากเต็มจอ" : "เต็มจอ"}
          title={full ? "ออกจากเต็มจอ (Esc)" : keyed("เต็มจอ", "cmp.full")}
          on={full}
          go={() => void setFull(!full)}
        >
          {full ? <IcCollapse size={15} /> : <IcExpand size={14} />}
        </Tool>
        <InfoTip title="ดูและเทียบ" tip={LOOK_TIP} />
      </div>
    </div>
  );
}
