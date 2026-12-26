/* แถบตอนเล่นตามแท็ก ฉากที่เท่าไหร่จากเท่าไหร่และเรื่องอะไร ข้าม เก็บเป็นรายการ หยุด (BUGS ข้อ 1112)
   อยู่ใต้แท็บของแผงขวา ไปแท็บอื่นระหว่างเล่นก็ยังเห็น */
import { IbPlayLine, IbSave, IbStop, IbTick, IbToEnd } from "../../../components/icons";
import { IcLost } from "../../../components/icons/scene";
import { Keep } from "../../../components/ui";
import { useEscClose } from "../../../lib/popup";
import { isTagged } from "../../../lib/poses/asScene";
import type { TagPlay, TagRun } from "./useTagPlay";

const SAVE = {
  no: { label: "เก็บเป็นรายการ", title: "เก็บลำดับนี้ไว้เล่นต่อกันภายหลัง อยู่เหนือรายชื่อฉาก ไม่สร้างไฟล์" },
  busy: { label: "กำลังเก็บ", title: "กำลังเก็บรายการ" },
  yes: { label: "เก็บแล้ว", title: "เก็บแล้ว อยู่เหนือรายชื่อฉากในแท็บฉาก" },
};
const LABELS = Object.values(SAVE).map((s) => s.label);

export default function TagPlayer({ tags, run }: { tags: TagPlay; run: TagRun }) {
  const { of, now, at, list, lost, kept } = run,
    last = at === list.length,
    save = SAVE[kept];
  useEscClose(true, tags.stop);
  return (
    <section className="sf-player" aria-label="กำลังเล่นตามแท็ก" data-sf-player>
      <p className="sf-now" role="status" data-sf-at={now.id}>
        <IbPlayLine size={16} />
        <span>
          <b>
            ฉากที่ {at} จาก {list.length}
          </b>
          <small title={now.title} data-elip>
            {now.title}
          </small>
        </span>
        <em title={of.kind === "heart" ? "ฉากที่กดหัวใจ" : of.name} data-elip>
          {of.kind === "heart" ? "หัวใจ" : of.name}
        </em>
      </p>
      {lost > 0 && (
        <p className="sf-lost" data-sf-lost>
          <IcLost size={14} />
          ข้าม {lost}&nbsp;ฉาก เพราะหาไฟล์หนังไม่เจอ
        </p>
      )}
      <div className="sf-acts">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title={last ? "ฉากสุดท้ายแล้ว กดเพื่อจบและกลับที่เดิม" : "ข้ามไปฉากถัดไป"}
          onClick={tags.skip}
          data-sf-skip
        >
          <IbToEnd size={14} />
          ข้าม
        </button>
        {/* รายการเล่นต่อกันเก็บได้เฉพาะฉากที่จำไว้ ช่วงจากหน้าติดแท็กลากแก้ได้ตลอด (BUGS ข้อ 1232) */}
        {!list.some(isTagged) && (
          <button
            type="button"
            className={"btn btn-ghost btn-sm" + (kept === "yes" ? " on" : "")}
            aria-disabled={kept !== "no" || undefined}
            title={save.title}
            onClick={() => kept === "no" && void tags.save()}
            data-sf-save
          >
            <Keep
              all={LABELS}
              icon={
                kept === "busy" ? (
                  <span className="spinner" />
                ) : kept === "yes" ? (
                  <IbTick size={14} />
                ) : (
                  <IbSave size={14} />
                )
              }
            >
              {save.label}
            </Keep>
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="หยุดเล่นและกลับไปเรื่องเดิมที่เวลาเดิม (Esc)"
          onClick={tags.stop}
          data-sf-stop
        >
          <IbStop size={12} />
          หยุด
        </button>
      </div>
    </section>
  );
}
