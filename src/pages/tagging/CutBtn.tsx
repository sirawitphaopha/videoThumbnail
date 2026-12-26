/* ปุ่มแบ่งซีนตรงภาพที่เห็น ภาพอยู่ตรงเส้นแบ่งพอดีเป็นปุ่มเอาเส้นออก (BUGS ข้อ 1231) */
import { IcScene } from "../../components/icons/encode";
import { IcJoinUp } from "../../components/icons/tagging";
import { Keep } from "../../components/ui";
import { cutAt } from "../../lib/tagging/cuts";
import type { Cuts } from "./useCuts";

const WORDS = ["แบ่งซีนตรงนี้", "เอาเส้นแบ่งออก"];
export default function CutBtn({ cuts, at }: { cuts: Cuts; at: number }) {
  const line = cutAt(cuts.list, at),
    on = line !== null;
  return (
    <button
      type="button"
      className={"btn btn-ghost btn-sm" + (cuts.why ? " sp-off" : "")}
      aria-disabled={!!cuts.why || undefined}
      title={cuts.why ?? (on ? "เอาเส้นแบ่งซีนตรงภาพนี้ออก สองซีนต่อกัน" : "เริ่มซีนใหม่ที่ภาพที่เห็นอยู่")}
      onClick={() => (on ? cuts.drop(line) : cuts.add(at))}
      data-tg-cutbtn={on ? "drop" : "add"}
    >
      <Keep all={WORDS} icon={on ? <IcJoinUp size={14} /> : <IcScene size={14} />}>
        {WORDS[on ? 1 : 0]}
      </Keep>
    </button>
  );
}
