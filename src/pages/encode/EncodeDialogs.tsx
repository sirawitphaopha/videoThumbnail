/* หน้าต่างซ้อนของหน้า encode เปิดได้ทีละบาน (BUGS ข้อ 1069)
   ของที่ย้อนกลับยาก ส่งต้นฉบับลงถังขยะ ลบชุด ปิดเครื่อง ถามก่อนทุกครั้ง */
import { useEffect, useState } from "react";
import CodecPanel from "../../components/CodecPanel";
import Dialog from "../../components/Dialog";
import { IbCross, IbTick, IbTrash, IcFile } from "../../components/icons";
import { Phr } from "../../components/ui";
import { encodeApi, myPresetApi, type EncoderInfo, type EncodeItem, type MyPreset } from "../../lib/api";
import { pickNow, withPick } from "../../lib/encode/describe";
import { fromPreset } from "../../lib/encode/presets";
import { myPresets } from "../../lib/encode/shared";
import { fmtSize } from "../../lib/format";
import AdvDialog from "./adv/AdvDialog";
import AutoDialog from "./auto/AutoDialog";
import DirDialog from "./DirDialog";
import DiscDialog from "./disc/DiscDialog";
import QualityLab from "./lab/QualityLab";
import PictureDialog from "./picture/PictureDialog";
import SaveAsk from "./SaveAsk";
import DropAsk from "./segment/DropAsk";
import { soundTrack } from "./soundTrack";
import type { EncodePg, SoundAsk } from "./useEncodePage";
import WorthDialog from "./worth/WorthDialog";
import { IcOut, IcPower, IcWarn } from "../../components/icons/encode";
import { titled } from "./marks";

export default function EncodeDialogs({ pg }: { pg: EncodePg }) {
  const { dlg, setDlg, acts } = pg,
    close = () => setDlg(null);
  return (
    <>
      {dlg?.kind === "auto" && <AutoDialog pg={pg} />}
      {dlg?.kind === "dir" && <DirDialog pg={pg} start={dlg.start} />}
      {dlg?.kind === "trash" && <TrashAsk pg={pg} item={dlg.item} />}
      {dlg?.kind === "segdrop" && <DropAsk pg={pg} item={dlg.item} />}
      {dlg?.kind === "save" && (
        <SaveAsk
          pg={pg}
          spec={pg.target.chosen.spec}
          name={pg.target.chosen.presetName.replace(/^แก้จาก /, "")}
          onSaved={(p) => pg.choose(p)}
          onClose={close}
        />
      )}
      {dlg?.kind === "del" && <DeleteAsk pg={pg} preset={dlg.preset} />}
      {dlg?.kind === "sound" && <SoundPanel pg={pg} ask={dlg.ask} />}
      {dlg?.kind === "picture" && <PictureDialog pg={pg} />}
      {dlg?.kind === "adv" && <AdvDialog pg={pg} mine={dlg.preset ?? null} />}
      {dlg?.kind === "lab" && <QualityLab pg={pg} bind={dlg.bind} onClose={close} />}
      {dlg?.kind === "disc" && <DiscDialog pg={pg} path={dlg.path} />}
      {dlg?.kind === "worth" && <WorthDialog pg={pg} onClose={close} />}
      {dlg?.kind === "shutdown" && (
        <Dialog
          open
          confirm
          onClose={close}
          title={titled(<IcPower size={17} />, "ปิดเครื่องเมื่อคิวเสร็จ")}
          actions={
            <>
              <button type="button" className="btn btn-ghost" onClick={close}>
                <IbCross size={14} />
                ยกเลิก
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  close();
                  void acts.after("shutdown");
                }}
                data-enc-shutdown-go
              >
                <IcPower size={15} />
                ปิดเครื่องเมื่อเสร็จ
              </button>
            </>
          }
        >
          <div className="enc-dlg" data-enc-dlg="shutdown">
            <p>
              <Phr>พอคิวเสร็จทุกเรื่อง โปรแกรมนับถอยหลัง 60 วินาทีแล้วสั่งปิดเครื่อง ระหว่างนั้นกดยกเลิกได้</Phr>
            </p>
            <p>
              <Phr>บันทึกงานในโปรแกรมอื่นไว้ก่อน ค่านี้ใช้รอบเดียว เปิดโปรแกรมใหม่แล้วกลับเป็นไม่ทำอะไร</Phr>
            </p>
          </div>
        </Dialog>
      )}
      <Dialog
        open={!!acts.refused?.open}
        onClose={acts.closeRefused}
        title={titled(<IcWarn size={17} />, acts.refused?.problem.title ?? "")}
        actions={
          <button type="button" className="btn btn-main" onClick={acts.closeRefused}>
            <IbCross size={14} />
            ปิด
          </button>
        }
      >
        <div className="enc-dlg" data-enc-dlg="problem">
          {acts.refused?.problem.detail.map((x) => (
            <p key={x}>
              <Phr>{x}</Phr>
            </p>
          ))}
          <p className="small">ยังไม่ได้เริ่มสักเรื่อง คิวกับค่าที่ตั้งไว้ยังอยู่ครบ</p>
        </div>
      </Dialog>
    </>
  );
}

function TrashAsk({ pg, item }: { pg: EncodePg; item: EncodeItem }) {
  const { acts, setDlg } = pg,
    busy = acts.busy === "trash",
    r = item.result;
  const go = async () => {
    if (busy) return;
    await acts.trash(item);
    setDlg(null);
  };
  return (
    <Dialog
      open
      confirm
      splitActions
      width={520}
      onClose={() => {
        if (!busy) setDlg(null);
      }}
      title={titled(<IbTrash size={17} />, "ส่งไฟล์ต้นฉบับลงถังขยะ")}
      actions={
        <>
          <button
            type="button"
            className="btn btn-danger"
            aria-disabled={busy || undefined}
            onClick={() => void go()}
            data-enc-trash-go
          >
            <IbTrash size={15} />
            {busy ? "กำลังส่งลงถังขยะ…" : "ส่งลงถังขยะ"}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            aria-disabled={busy || undefined}
            onClick={() => !busy && setDlg(null)}
          >
            <IbTick size={14} />
            เก็บต้นฉบับไว้
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="trash">
        <FileLine
          icon={<IcFile size={13} />}
          label="ต้นฉบับที่จะส่งลงถังขยะ"
          path={item.job.src}
          size={r?.srcSize ?? item.source?.size ?? 0}
        />
        {r && <FileLine icon={<IcOut size={13} />} label="ไฟล์ใหม่ที่ตรวจผ่านแล้ว ยังอยู่ที่เดิม" path={r.path} size={r.size} />}
        <p className="small">เอาคืนจากถังขยะของ Windows ได้จนกว่าจะล้าง</p>
        <p className="small">ก่อนส่ง โปรแกรมเช็กอีกครั้งว่าไฟล์ใหม่ยังอยู่ครบ</p>
      </div>
    </Dialog>
  );
}

/** ไฟล์เดิมกับไฟล์ใหม่ชื่อซ้ำกันได้ ต้องเห็นโฟลเดอร์ด้วยจึงรู้ว่าอันไหน */
type FileLineProps = { icon: React.ReactNode; label: string; path: string; size: number };
const FileLine = ({ icon, label, path, size }: FileLineProps) => (
  <div className="enc-file">
    <span className="small enc-iconed">
      {icon}
      {label}
    </span>
    <b className="brk">{path.split(/[\\/]/).pop()}</b>
    <span className="enc-file-at">
      <span className="brk">{path.replace(/[\\/][^\\/]*$/, "")}</span>
      <b>{fmtSize(size)}</b>
    </span>
  </div>
);

function DeleteAsk({ pg, preset }: { pg: EncodePg; preset: MyPreset }) {
  const { acts, setDlg, choose } = pg;
  const go = async () => {
    try {
      await myPresetApi.remove(preset.id);
      setDlg(null);
      // ค่าที่ตั้งอยู่ยังเหมือนเดิม แค่ไม่มีชุดให้อ้างแล้ว
      choose({ ...fromPreset({ ...preset, group: "", note: "" }), id: "", name: preset.name });
      await myPresets.refresh();
      acts.toast({ kind: "ok", title: `ลบชุด ${preset.name} แล้ว` });
    } catch (e) {
      acts.bad(e, "ลบชุดไม่ได้");
    }
  };
  return (
    <Dialog
      open
      confirm
      splitActions
      onClose={() => setDlg(null)}
      title={titled(<IbTrash size={17} />, `ลบชุด ${preset.name}`)}
      actions={
        <>
          <button type="button" className="btn btn-danger" onClick={() => void go()} data-enc-del-go>
            <IbTrash size={15} />
            ลบชุดนี้
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setDlg(null)}>
            <IbTick size={14} />
            เก็บไว้
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="del">
        <p>
          <Phr>ลบแล้วเอาคืนไม่ได้ ถ้าอยากเก็บไว้ใช้ทีหลังให้กดส่งออกเป็นไฟล์ก่อน เรื่องในคิวที่ใช้ชุดนี้อยู่ยังใช้ค่าเดิมต่อ</Phr>
        </p>
      </div>
    </Dialog>
  );
}

/** แผงแปลงเสียงตัวเดียวกับหน้ากราฟเสียง ใช้กับแทร็กเดียวหรือเป็นกฎของทุกแทร็ก */
function SoundPanel({ pg, ask }: { pg: EncodePg; ask: SoundAsk }) {
  const [encoders, setEncoders] = useState<EncoderInfo[] | null>(null);
  useEffect(() => {
    encodeApi.status().then(setEncoders, () => setEncoders([]));
  }, []);
  const { target, setTracks, setAudioRule, setDlg } = pg,
    it = target.items.find((x) => x.source),
    a = it?.source?.audio.find((x) => ask.stream === null || x.stream === ask.stream);
  return (
    <CodecPanel
      encodePage
      track={soundTrack(it, a, ask)}
      encoders={encoders}
      title={
        ask.stream === null
          ? target.items.length
            ? `ทุกแทร็กของ ${target.items.length} เรื่อง`
            : "ทุกแทร็กของไฟล์ที่จะเพิ่ม"
          : undefined
      }
      onClose={() => setDlg(null)}
      onApply={(spec, pair) => {
        setDlg(null);
        const base = target.chosen.spec.audio;
        const rule = spec
          ? { mode: "convert" as const, alsoCopy: pair, spec }
          : { ...base, mode: "copy" as const, alsoCopy: false };
        if (ask.stream === null) setAudioRule(rule);
        else if (it)
          setTracks(it, withPick(it.job.tracks, { ...pickNow(it, ask.stream, true), keep: true, audio: rule }));
      }}
    />
  );
}
