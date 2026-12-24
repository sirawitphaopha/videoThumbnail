/* แถบระหว่างตัดหรือรวม ทำไปเท่าไหร่ กับปุ่มหยุด (BUGS ข้อ 1112) · สูงเท่าบรรทัดสถานะอื่น */
import { IbStop } from "../../../components/icons";
import type { Work } from "./useWork";

export default function WorkRun<T>({ work, doing }: { work: Work<T>; doing: string }) {
  const { state, stop } = work;
  if (state.at !== "busy") return null;
  return (
    <div className="an-state" role="status" data-sc-busy>
      <span className="spinner" aria-hidden="true" />
      <b>{state.stopping ? "กำลังหยุด" : `${doing} ${Math.round(state.done * 100)}%`}</b>
      <progress className="an-prog" value={state.done} aria-label="ความคืบหน้า" />
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (state.stopping ? " an-off" : "")}
        aria-disabled={state.stopping || undefined}
        onClick={stop}
        data-sc-stop
      >
        <IbStop size={12} />
        หยุด
      </button>
    </div>
  );
}
