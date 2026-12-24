/* ท้ายแผงรวม ปุ่มรวม ระหว่างรวม และผลที่ได้ อยู่ที่เดียวกันสูงเท่ากัน (BUGS ข้อ 1112)
   พลาดแล้วเหตุผลลอยเหนือฟอร์มจนกดปิด ปุ่มรวมยังอยู่ให้ลองใหม่ */
import { IbCross, IbMerge, IbSave, IbTick, IcFolder } from "../../../components/icons";
import { IcEncode, IcOut } from "../../../components/icons/encode";
import { CardIcon, Keep } from "../../../components/ui";
import { vencShelfApi, type SceneJoined } from "../../../lib/api";
import { openEncoded } from "../../../lib/encodeBus";
import { fmtSize } from "../../../lib/format";
import type { How } from "../cut/useCut";
import { ToQueue } from "../cut/CutState";
import { useReveal } from "../make/useClipDir";
import WorkRun from "../make/WorkRun";
import type { SceneGo } from "../ScenePage";
import type { JoinPg } from "./useJoin";

const GO: Record<How, string> = { copy: "รวมเป็นไฟล์เดียว", encode: "ส่งเข้าคิว encode" };

export default function JoinEnd({ jp, go }: { jp: JoinPg; go: SceneGo }) {
  const { work, why, how, join } = jp,
    { state } = work,
    Mark = how === "copy" ? IbMerge : IcEncode;
  if (state.at === "busy") return <WorkRun work={work} doing="กำลังรวม" />;
  if (state.at === "made") return <Made file={state.got} adult={!!join.scenes[0]?.adult} />;
  if (state.at === "queued")
    return (
      <div className="an-state good" role="status" data-sc-saved>
        <CardIcon kind="done" />
        <span className="an-words">
          <b>ส่งเข้าคิวแล้ว</b>
        </span>
        <ToQueue onEncode={go.onEncode} />
      </div>
    );
  return (
    <>
      {state.at === "failed" && (
        <div className="an-state bad sj-error" role="alert" data-sc-error>
          <CardIcon kind="bad" />
          <span className="sj-errw">
            <b>ยังไม่ได้ไฟล์</b> {state.why}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="ปิดข้อความนี้"
            title="ปิดข้อความนี้"
            onClick={work.forget}
            data-sc-error-close
          >
            <IbCross size={13} />
          </button>
        </div>
      )}
      <div className="sj-ends">
        <KeepBtn join={join} />
        <button
          type="button"
          className={"btn sj-go " + (why ? "btn-wait" : "btn-main")}
          aria-disabled={!!why || undefined}
          title={why ?? undefined}
          onClick={jp.go}
          data-sc-go
        >
          <Keep all={Object.values(GO)} icon={<Mark size={15} />}>
            {GO[how]}
          </Keep>
        </button>
      </div>
    </>
  );
}

/** เก็บลำดับนี้เป็นรายการไว้เล่นซ้ำ ไม่สร้างไฟล์ · รายการที่เก็บแล้วแก้อะไรบันทึกให้เอง ปุ่มจึงบอกสถานะแทน */
function KeepBtn({ join }: { join: JoinPg["join"] }) {
  const { list, saving, unsaved, name, scenes } = join,
    kept = !!list && !unsaved,
    why = saving
      ? "กำลังบันทึก"
      : kept
        ? "รายการนี้บันทึกไว้แล้ว แก้ลำดับหรือชื่อแล้วบันทึกให้เอง"
        : scenes.length < 2
          ? "เลือกอย่างน้อย 2 ฉากก่อน"
          : name.trim()
            ? null
            : "ตั้งชื่อก่อนจึงบันทึกได้";
  return (
    <button
      type="button"
      className={"btn btn-ghost" + (why ? " an-off" : "")}
      aria-disabled={!!why || undefined}
      title={why ?? "บันทึกลำดับนี้ไว้เล่นต่อกันซ้ำได้ ไม่สร้างไฟล์"}
      onClick={() => !why && void join.keep()}
      data-sc-keep
    >
      <Keep
        all={["เก็บรายการ", "เก็บแล้ว"]}
        icon={
          saving ? <span className="spinner" aria-hidden="true" /> : kept ? <IbTick size={14} /> : <IbSave size={14} />
        }
      >
        {kept ? "เก็บแล้ว" : "เก็บรายการ"}
      </Keep>
    </button>
  );
}

function Made({ file, adult }: { file: SceneJoined; adult: boolean }) {
  const reveal = useReveal();
  /** ชั้นไฟล์ที่แปลงเปิดด้วยเลขรายการ หาจากที่อยู่ไฟล์ · หาไม่เจอก็ยังไปที่ชั้นนั้น */
  const show = async () => {
    const got = await vencShelfApi.list(adult).catch(() => null);
    openEncoded({ id: got?.items.find((x) => x.path === file.path)?.id ?? "", adult });
  };
  return (
    <div className="an-state good" role="status" data-sc-saved={file.path}>
      <CardIcon kind="done" />
      <span className="an-words" title={file.path}>
        <b>รวมแล้ว {file.frames.toLocaleString("en-US")}&nbsp;เฟรม</b>
        <small>{fmtSize(file.bytes)}</small>
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        title="ไปที่ไฟล์นี้ในชั้นไฟล์ที่แปลง"
        onClick={() => void show()}
        data-sc-shelf
      >
        <IcOut size={15} />
        ดูไฟล์
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="เปิดโฟลเดอร์"
        title="เปิดโฟลเดอร์ที่เก็บไฟล์นี้"
        onClick={() => reveal(file.path)}
        data-sc-reveal
      >
        <IcFolder size={15} />
      </button>
    </div>
  );
}
