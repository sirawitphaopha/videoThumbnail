/* โฟลเดอร์ที่เฝ้า ไฟล์หนังที่เขียนเสร็จแล้วเข้าคิวเองตามชุดที่ตั้งไว้ (แผน encode ชั้น 5.4) */
import { useState } from "react";
import { IbCross, IbPlay, IbTrash, IcFolder, IcPlus, IcRefresh } from "../../../components/icons";
import { IcBranch, IcOut, IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { Phr, Switch } from "../../../components/ui";
import type { EncodeAuto, WatchFolder } from "../../../lib/api/auto";
import { tip } from "../../../lib/tips";
import { pickOutFolder, pickWatchFolder } from "../pick";
import type { EncodePg } from "../useEncodePage";
import type { AutoTools } from "./useAuto";

export default function FoldersTab({ pg, tools }: { pg: EncodePg; tools: AutoTools }) {
  /** เลือกโฟลเดอร์แล้ว รอตอบว่าเอาไฟล์ที่มีอยู่แล้วด้วยไหม */
  const [asking, setAsking] = useState<string | null>(null);
  const folders = tools.auto?.folders ?? [];
  const add = async (old: boolean) => {
    if (!asking) return;
    const { spec, preset, presetName } = pg.forNew();
    const fresh = {
      id: "",
      dir: asking,
      sub: true,
      out: "",
      preset,
      presetName,
      spec,
      on: true,
      start: false,
      added: 0,
    };
    if (await tools.saveFolder(fresh, old)) setAsking(null);
  };
  return (
    <>
      <p className="small">
        <Phr>ไฟล์หนังที่เข้ามาในโฟลเดอร์ รอจนขนาดนิ่งสิบวินาทีและไม่มีโปรแกรมไหนเขียนอยู่ แล้วใส่คิวให้เอง ต้นฉบับไม่ถูกแตะ</Phr>
        <InfoTip title="เฝ้าโฟลเดอร์" tip={tip("encode.watch")} />
      </p>
      <div className="auto-list" data-auto-folders={folders.length}>
        {folders.map((f) => (
          <Row key={f.id} f={f} pg={pg} tools={tools} />
        ))}
        {!folders.length && !asking && <p className="auto-none">ยังไม่ได้เฝ้าโฟลเดอร์ไหน</p>}
      </div>
      {asking ? (
        <div className="auto-ask" data-auto-ask>
          <span data-elip title={asking}>
            {asking}
          </span>
          <button type="button" className="btn btn-main btn-sm" onClick={() => void add(false)} data-auto-new-only>
            <IbPlay size={13} />
            เริ่มจากไฟล์ที่มาใหม่
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void add(true)} data-auto-with-old>
            <IcPlus size={13} />
            ใส่ไฟล์ที่มีอยู่แล้วด้วย
          </button>
          <button type="button" className="ib" aria-label="ไม่เพิ่มโฟลเดอร์นี้" title="ไม่เพิ่ม" onClick={() => setAsking(null)}>
            <IbCross size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-main btn-sm auto-add"
          onClick={() => void pickWatchFolder().then((dir) => dir && setAsking(dir))}
          data-auto-add
        >
          <IcFolder size={15} />
          เพิ่มโฟลเดอร์ที่จะเฝ้า
        </button>
      )}
    </>
  );
}

function Row({ f, pg, tools }: { f: EncodeAuto["folders"][number]; pg: EncodePg; tools: AutoTools }) {
  const { trouble, ...folder } = f,
    save = (patch: Partial<WatchFolder>) => void tools.saveFolder({ ...folder, ...patch });
  const now = pg.forNew();
  return (
    <section className={"auto-row" + (f.on ? "" : " off")} data-auto-row={f.id} data-on={f.on || undefined}>
      <header>
        <Switch on={f.on} label={`เฝ้า ${f.dir}`} onChange={(on) => save({ on })} />
        <b data-elip title={f.dir}>
          {f.dir}
        </b>
        <span className="small">{f.added ? `ใส่คิวไปแล้ว ${f.added.toLocaleString("en-US")} ไฟล์` : "ยังไม่มีไฟล์เข้าคิว"}</span>
        <button
          type="button"
          className="ib bad"
          aria-label={`เลิกเฝ้า ${f.dir}`}
          title="เลิกเฝ้า เรื่องที่อยู่ในคิวแล้วยังอยู่"
          onClick={() => void tools.removeFolder(f.id)}
          data-auto-remove
        >
          <IbTrash size={14} />
        </button>
      </header>
      {f.on && trouble && (
        <p className="auto-bad" role="alert" data-auto-trouble>
          <IcWarn size={13} />
          <Phr>{trouble}</Phr>
        </p>
      )}
      <div className="auto-opts">
        <label>
          <IcBranch size={13} />
          รวมโฟลเดอร์ย่อย
          <Switch on={f.sub} label="รวมโฟลเดอร์ย่อย" onChange={(sub) => save({ sub })} />
        </label>
        <label data-auto-start>
          <IbPlay size={12} />
          เริ่มแปลงเอง
          <Switch on={f.start} label="ใส่คิวแล้วเริ่มแปลงเอง" onChange={(start) => save({ start })} />
        </label>
        <span data-elip title={f.presetName} data-auto-preset>
          ใช้ {f.presetName || "ค่าที่ตั้งเอง"}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          title={`เปลี่ยนเป็น ${now.presetName || "ค่าที่ตั้งเอง"} ซึ่งเป็นค่าที่ตั้งอยู่ในหน้านี้`}
          onClick={() => save({ spec: now.spec, preset: now.preset, presetName: now.presetName })}
          data-auto-use
        >
          <IcRefresh size={12} />
          ใช้ค่าที่ตั้งอยู่ตอนนี้
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          title={f.out || "ที่เดียวกับหน้า encode"}
          onClick={() => void pickOutFolder().then((out) => out && save({ out }))}
          data-auto-out
        >
          <IcOut size={12} />
          {f.out ? "เปลี่ยนที่เก็บไฟล์ใหม่" : "แยกที่เก็บไฟล์ใหม่"}
        </button>
      </div>
    </section>
  );
}
