/* ห้องลองค่า เข้ารหัสฉากสั้น ๆ ด้วยค่าหลายระดับ แล้ววางภาพ ขนาด เวลา และคะแนนไว้ข้างกัน (แผน encode ชั้น 4.2 · รายงานข้อ 18.5.7)
   เป็นตัวเลือก ไม่ลองก็เริ่มแปลงได้ · เปิดจากหน้าตั้งค่าละเอียด หัวข้อคุณภาพ หรือช่องเลือกตัวเข้ารหัส กดใช้ค่านี้แล้วค่ากลับไปที่ช่องเดิม */
import "../../../styles/encode/lab.css";
import Dialog from "../../../components/Dialog";
import { IbCross, IbPlay, IbStop, IcCheck, IcClock, IcInfo } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import { Keep, Phr } from "../../../components/ui";
import { longText } from "../../../lib/encode/describe";
import { nearPairs, scoreName } from "../../../lib/encode/labScore";
import { labKey, labName, valueName } from "../../../lib/encode/labValues";
import { tip } from "../../../lib/tips";
import { stateMark } from "../marks";
import { IcLab } from "./labMarks";
import LabSetup from "./LabSetup";
import LabTable from "./LabTable";
import { useLab, type Lab, type LabProps } from "./useLab";

type Props = LabProps & {
  /** ใส่ค่ากลับที่ช่องเดิม */
  onUse: (value: string) => void;
  onClose: () => void;
};
export default function LabRoom({ onUse, onClose, ...p }: Props) {
  const lab = useLab(p);
  return (
    <Dialog
      open
      onClose={onClose}
      width={1560}
      height="calc(100vh - 48px)"
      title={
        <span className="enc-dlgt lab-title">
          <IcLab size={17} />
          {p.what.kind === "exe" ? (
            <b>เทียบสองรุ่นของตัวเข้ารหัส</b>
          ) : (
            <>
              ลองค่า <b>{labName(p.what)}</b>
            </>
          )}
          <InfoTip title="ห้องลองค่า" tip={tip("encode.lab.room")} />
          <small data-elip title={p.item.title}>
            กับ {p.item.title}
          </small>
        </span>
      }
      actions={<Acts lab={lab} onClose={onClose} />}
    >
      <div
        className="enc-dlg labroom"
        data-lab
        data-enc-dlg="lab"
        data-state={lab.state}
        data-lab-field={labKey(p.what)}
      >
        <LabSetup lab={lab} />
        <LabTable
          lab={lab}
          onUse={(value) => {
            onClose();
            onUse(value);
          }}
        />
      </div>
    </Dialog>
  );
}

const GO = ["เริ่มลอง", "ลองอีกรอบ", "หยุดลอง", "กำลังหยุด…"];
function Acts({ lab, onClose }: { lab: Lab; onClose: () => void }) {
  const { state, stuck, stopping, go, stop } = lab,
    work = state === "work";
  return (
    <>
      <Status lab={lab} />
      <button type="button" className="btn btn-ghost" onClick={onClose} data-lab-close>
        <IbCross size={14} />
        ปิด
      </button>
      {work ? (
        <button
          type="button"
          className="btn btn-bad"
          aria-disabled={stopping || undefined}
          onClick={stop}
          data-lab-stop
        >
          <Keep all={GO} icon={<IbStop size={13} />}>
            {stopping ? GO[3] : GO[2]}
          </Keep>
        </button>
      ) : (
        <button
          type="button"
          className={"btn " + (stuck ? "btn-wait" : "btn-main")}
          aria-disabled={!!stuck || undefined}
          title={stuck ?? "เข้ารหัสจริงเฉพาะฉากที่เลือก ค่าที่ตั้งไว้ยังไม่เปลี่ยน"}
          onClick={() => void go()}
          data-lab-go
        >
          <Keep all={GO} icon={<IbPlay size={14} />}>
            {state === "idle" ? GO[0] : GO[1]}
          </Keep>
        </button>
      )}
    </>
  );
}

/** บรรทัดเดียวซ้ายล่าง กำลังทำอะไร ควรรู้อะไร หรือเริ่มไม่ได้เพราะอะไร */
function Status({ lab }: { lab: Lab }) {
  const { state, step, stuck, run, what } = lab,
    near = run && state !== "work" ? nearPairs(run.cells) : null;
  if (state === "work")
    return (
      <span className="lab-status" role="status" data-lab-step>
        <progress className="encbar" max={100} value={step?.pct ?? 0} aria-label="ความคืบหน้า" />
        <b>{Math.floor(step?.pct ?? 0)}%</b>
        <span className="enc-iconed" data-elip>
          {stateMark("work", 13)}
          {step?.phase ?? "กำลังเริ่มลอง"}
        </span>
        {step?.eta != null && (
          <span className="enc-iconed">
            <IcClock size={13} />
            เหลือราว {longText(step.eta)}
          </span>
        )}
      </span>
    );
  if (stuck)
    return (
      <span className="lab-status bad" role="status">
        <IcInfo size={15} />
        <span>
          <Phr>{stuck}</Phr>
        </span>
      </span>
    );
  if (near)
    return (
      <span className="lab-status near" role="status" data-lab-near>
        <IcInfo size={15} />
        <span>
          <Phr>
            {`คะแนน ${scoreName(near.kind)} ของ ${what.kind === "field" ? `${labName(what)} ` : ""}${near.pairs
              .map(([a, b]) => `${valueName(what, a)} กับ ${valueName(what, b)}`)
              .join(" และ ")} ห่างกันไม่ถึง 1 ต่างกันน้อยกว่าที่ตาเห็น`}
          </Phr>
        </span>
      </span>
    );
  return (
    <span className="lab-status" role="status">
      {state === "idle" ? <IcInfo size={15} /> : state === "stop" ? stateMark("stop", 14) : <IcCheck size={15} />}
      <span>
        <Phr>
          {state === "idle"
            ? "ไม่ลองก็ได้ ปิดหน้าต่างนี้แล้วเริ่มแปลงได้ตามปกติ"
            : state === "stop"
              ? "หยุดแล้ว ผลของค่าที่ลองเสร็จยังใช้ได้"
              : "ลองครบแล้ว กดที่ภาพเพื่อเทียบเต็มจอกับต้นฉบับ"}
        </Phr>
      </span>
    </span>
  );
}
