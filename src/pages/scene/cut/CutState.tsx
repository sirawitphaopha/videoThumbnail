/* บรรทัดล่างของหน้าต่างตัดฉาก เก็บที่ไหน กำลังตัดถึงไหน เสร็จแล้วหรือพลาดเพราะอะไร (BUGS ข้อ 1112) · สูงเท่ากันทุกสภาพ */
import { IcFolder, IcGallery } from "../../../components/icons";
import { IcEncode } from "../../../components/icons/encode";
import { CardIcon } from "../../../components/ui";
import type { SceneFile } from "../../../lib/api";
import { fmtSize } from "../../../lib/format";
import { requestGalleryJump } from "../../../lib/galleryJump";
import { framesIn } from "../../../lib/scene/joinCalc";
import { useReveal } from "../make/useClipDir";
import WorkRun from "../make/WorkRun";
import type { CutProps } from "./CutDialog";
import type { CutPg } from "./useCut";

const nameIn = (path: string) => path.split(/[\\/]/).pop() ?? path;

export default function CutState({ pg, go }: { pg: CutPg; go: CutProps["go"] }) {
  const { work, dir, s, copy } = pg,
    { state } = work,
    reveal = useReveal(),
    had = s.files ?? [];
  if (state.at === "busy") return <WorkRun work={work} doing="กำลังตัด" />;
  if (state.at === "failed")
    return (
      <div className="an-state bad" role="alert" data-sc-error>
        <CardIcon kind="bad" />
        <span className="an-words" title={state.why}>
          <b>ยังไม่ได้ไฟล์</b> {state.why}
        </span>
      </div>
    );
  if (state.at === "queued")
    return (
      <div className="an-state good" role="status" data-sc-saved>
        <CardIcon kind="done" />
        <span className="an-words">
          <b>ส่งเข้าคิว encode แล้ว</b> กดเริ่มที่หน้า encode ไฟล์ที่ได้จะขึ้นในคลังภาพ
        </span>
        <ToQueue onEncode={go.onEncode} />
      </div>
    );
  if (state.at === "made") return <Made pg={pg} file={state.got} onGallery={go.onGallery} />;
  return (
    <div className="an-state">
      <IcFolder size={15} />
      <span className="an-words" title={dir || undefined}>
        {dir && <span className={had.length ? "an-one" : undefined}>{`${copy ? "เก็บที่" : "ไฟล์ที่ได้จะเก็บที่"} ${dir}`}</span>}
        {had.length > 0 && <small>{`ฉากนี้ตัดไว้แล้ว ${had.length} ไฟล์ ของเดิมไม่ถูกทับ`}</small>}
      </span>
      {had.length > 0 && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title={`เปิดโฟลเดอร์ของไฟล์ล่าสุด ${nameIn(had.at(-1)!.path)}`}
          onClick={() => reveal(had.at(-1)!.path)}
          data-sc-had
        >
          <IcFolder size={15} />
          ไฟล์ที่ตัดไว้
        </button>
      )}
    </div>
  );
}

function Made({ pg: { s }, file, onGallery }: { pg: CutPg; file: SceneFile; onGallery: () => void }) {
  const reveal = useReveal(),
    why = s.movie ? null : "หนังเรื่องนี้ไม่อยู่บนชั้น คลังภาพจึงไม่มีไฟล์ของเรื่องนี้";
  return (
    <div className="an-state good" role="status" data-sc-saved={file.path}>
      <CardIcon kind="done" />
      <span className="an-words" title={file.path}>
        <b>
          ตัดแล้ว {framesIn(file).toLocaleString("en-US")}&nbsp;เฟรม {fmtSize(file.bytes)}
        </b>{" "}
        {nameIn(file.path)}
      </span>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => reveal(file.path)} data-sc-reveal>
        <IcFolder size={15} />
        เปิดโฟลเดอร์
      </button>
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (why ? " an-off" : "")}
        aria-disabled={!!why || undefined}
        title={why ?? "ไปที่ไฟล์นี้ในคลังภาพ"}
        onClick={() => {
          if (why) return;
          requestGalleryJump(`${s.file.path}|${file.frames[0]}|${file.path}`);
          onGallery();
        }}
        data-sc-gallery
      >
        <IcGallery size={15} />
        ดูในคลังภาพ
      </button>
    </div>
  );
}

/** ไปดูเรื่องที่เพิ่งส่งเข้าคิว */
export function ToQueue({ onEncode }: { onEncode?: () => void }) {
  return (
    <button
      type="button"
      className={"btn btn-ghost btn-sm" + (onEncode ? "" : " an-off")}
      aria-disabled={!onEncode || undefined}
      title={onEncode ? "ไปหน้า encode ดูเรื่องที่เพิ่งส่ง" : "เปิดหน้า encode จากหน้านี้ไม่ได้"}
      onClick={onEncode}
      data-sc-queue
    >
      <IcEncode size={15} />
      ไปที่คิว
    </button>
  );
}
