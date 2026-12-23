/* ถามก่อนเอารายการออกกับส่งไฟล์ลงถังขยะ (BUGS ข้อ 1105) · บอกว่าไฟล์ไหนโดน ไฟล์ไหนไม่โดน พร้อมขนาด */
import Dialog from "../../../components/Dialog";
import { IbCross, IbTick, IbTrash, IcFile } from "../../../components/icons";
import { IcOut } from "../../../components/icons/encode";
import { CardIcon, Phr } from "../../../components/ui";
import { awayWhy, sourceAway } from "../../../lib/encode/shelf";
import { titled } from "../marks";
import FileCard from "./FileCard";
import type { ShelfAsk } from "./useShelfRun";
import type { MadeShelf } from "./useMadeShelf";

type Go = { mark: `data-es-${string}`; icon: React.ReactNode; label: string; busy: string; stay: string };
const WORDS: Record<ShelfAsk["kind"], Go & { title: string }> = {
  trash: {
    title: "ส่งไฟล์ที่แปลงลงถังขยะ",
    mark: "data-es-trash-go",
    icon: <IbTrash size={15} />,
    label: "ส่งลงถังขยะ",
    busy: "กำลังส่งลงถังขยะ…",
    stay: "เก็บไฟล์ไว้",
  },
  forget: {
    title: "เอาออกจากรายการ",
    mark: "data-es-forget-go",
    icon: <IbCross size={15} />,
    label: "เอาออกจากรายการ",
    busy: "กำลังเอาออก…",
    stay: "เก็บรายการไว้",
  },
};

export default function MadeAsk({ sh }: { sh: MadeShelf }) {
  const { ask, closeAsk, run } = sh;
  if (!ask) return null;
  const { kind, it } = ask,
    w = WORDS[kind],
    busy = run.busy === kind;
  const go = async () => {
    if (busy) return;
    await run[kind](it);
    closeAsk();
  };
  const leave = () => {
    if (!busy) closeAsk();
  };
  return (
    <Dialog
      open
      confirm
      splitActions
      width={520}
      onClose={leave}
      title={titled(w.icon, w.title)}
      actions={
        <>
          <button
            type="button"
            className="btn btn-danger"
            aria-disabled={busy || undefined}
            onClick={() => void go()}
            {...{ [w.mark]: "" }}
          >
            {w.icon}
            {busy ? w.busy : w.label}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            aria-disabled={busy || undefined}
            onClick={leave}
            data-es-stay
          >
            <IbTick size={14} />
            {w.stay}
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg={"es-" + kind}>
        {kind === "trash" ? <Trash ask={ask} /> : <Forget ask={ask} />}
      </div>
    </Dialog>
  );
}

function Trash({ ask: { it } }: { ask: ShelfAsk }) {
  const lost = sourceAway(it);
  return (
    <>
      <FileCard icon={<IcOut size={13} />} label="ไฟล์ที่จะส่งลงถังขยะ" path={it.path} size={it.size} />
      <FileCard
        icon={<IcFile size={13} />}
        label="ต้นฉบับ ไม่ถูกแตะ"
        path={it.src}
        size={it.srcSize}
        note={it.trashed ? "อยู่ในถังขยะแล้ว" : awayWhy(lost, it.src, "ต้นฉบับ")}
      />
      {/* ลบไปแล้วเหลือแต่ไฟล์ที่กำลังจะลบ เป็นเรื่องที่ต้องรู้ก่อนกด */}
      {(lost === "gone" || it.trashed) && (
        <div className="stat warn" data-es-lastcopy>
          <CardIcon kind="warn" />
          <div>
            <b>ไฟล์นี้อาจเป็นไฟล์เดียวที่เหลือของเรื่องนี้</b>
          </div>
        </div>
      )}
      <p className="small">เอาคืนจากถังขยะของ Windows ได้จนกว่าจะล้าง แต่รายการกับค่าที่ใช้แปลงจะหายไปจากหน้านี้</p>
      {it.onShelf && <p className="small">เรื่องนี้อยู่บนชั้น โปรแกรมเอาลงจากชั้นให้ด้วย</p>}
    </>
  );
}

function Forget({ ask: { it } }: { ask: ShelfAsk }) {
  return (
    <>
      <FileCard icon={<IcOut size={13} />} label="ไฟล์ยังอยู่ที่เดิม ไม่ถูกลบ" path={it.path} size={it.size} />
      <p>
        <Phr>ค่าที่ใช้แปลง คำสั่ง และผลเทียบของเรื่องนี้จะหายไปจากหน้านี้ เอากลับมาไม่ได้</Phr>
      </p>
      {it.onShelf && <p className="small">เรื่องนี้อยู่บนชั้น โปรแกรมเอาลงจากชั้นให้ด้วย</p>}
    </>
  );
}
