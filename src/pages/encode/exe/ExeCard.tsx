/* หัวข้อตัวเข้ารหัสวิดีโอในหน้าตั้งค่า เพิ่ม exe ของตัวต้นฉบับ ตั้งเป็นค่าตั้งต้น เอาออก (แผน encode ชั้น 3.2)
   ลองเข้ารหัสจริงก่อนรับทุกครั้ง ไม่ผ่านบอกเหตุผลที่ Rust ให้มาคำต่อคำ ค้างไว้จนกว่าจะปิดหรือเพิ่มใหม่ */
import { useState } from "react";
import { IbStop, IcClose, IcPlus, IcRefresh } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import { useToast } from "../../../components/Toasts";
import { CardIcon, Phr } from "../../../components/ui";
import { api, ENCODE_SET_DEFAULT, type EncoderExe } from "../../../lib/api";
import { exeTitle } from "../../../lib/encode/exeList";
import {
  closeFailed,
  refreshExes,
  removeExe,
  stopTrying,
  tryExe,
  useExes,
  useFreshExes,
} from "../../../lib/encode/exes";
import { problemOf } from "../../../lib/encode/problem";
import { useSettings } from "../../../lib/settings";
import { tip } from "../../../lib/tips";
import "../../../styles/encode/exe.css";
import { pickEncoderExe } from "../pick";
import ExeRemove from "./ExeRemove";
import ExeTable, { ExeWaiting } from "./ExeTable";

const fileOf = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** shown หัวข้อนี้เปิดอยู่ เปิดเมื่อไหร่ดูไฟล์ใหม่ */
export default function ExeCard({ shown }: { shown: boolean }) {
  useFreshExes(shown);
  const { list, error, trying, failed } = useExes(),
    { settings, update } = useSettings(),
    toast = useToast(),
    [removing, setRemoving] = useState<EncoderExe | null>(null);
  const encode = settings?.encode ?? ENCODE_SET_DEFAULT,
    defaults = encode.exeDefault ?? {};
  /** Rust เขียนรายชื่อลงค่าตั้งเอง ส่งก้อนว่างไปได้ค่าตั้งล่าสุดกลับมา */
  const sync = () => update({});
  const bad = (e: unknown, title: string) => {
    const p = problemOf(e, title);
    toast({ kind: "bad", title: p.title, detail: p.detail.join("  ") });
  };

  const add = async (path: string | null) => {
    if (!path || trying) return;
    const exe = await tryExe(path, sync);
    if (exe) toast({ kind: "ok", ms: 3000, title: `ใช้ ${exeTitle(exe)} ได้แล้ว` });
  };
  const setDefault = ({ codec, id }: EncoderExe) =>
    void update({ encode: { ...encode, exeDefault: { ...defaults, [codec]: id } } });
  const remove = async (exe: EncoderExe) => {
    try {
      await removeExe(exe.id, sync);
      toast({ kind: "ok", ms: 3000, title: `เอา ${exe.name} ออกจากรายชื่อแล้ว`, detail: "ไฟล์ในเครื่องยังอยู่" });
    } catch (e) {
      bad(e, "เอาตัวเข้ารหัสออกจากรายชื่อไม่ได้");
    }
    setRemoving(null);
  };

  return (
    <div id="set-vencoders" className="ex" data-ex-list>
      <div className="ex-head">
        <h3>
          ตัวเข้ารหัสวิดีโอ
          <InfoTip title="ตัวเข้ารหัสวิดีโอ" tip={tip("encode.exe.list")} />
        </h3>
        <button
          type="button"
          className={"btn btn-sm " + (trying ? "btn-wait" : "btn-main")}
          aria-disabled={!!trying || undefined}
          title={trying ? "รอให้ลองตัวนี้เสร็จก่อน จึงเพิ่มตัวถัดไปได้" : "เลือกไฟล์ exe แล้วโปรแกรมลองให้ก่อนรับ"}
          onClick={() => !trying && void pickEncoderExe().then(add)}
          data-ex-add
        >
          <IcPlus size={15} />
          เพิ่มตัวเข้ารหัส
        </button>
        {!trying && !failed && (
          <div className="ex-slot">
            <p className="small">
              <Phr>
                {
                  "โปรแกรมใช้ ffmpeg ที่แนบมาเป็นค่าตั้งต้น เพิ่ม exe ของตัวต้นฉบับหรือตัวที่มีคนแก้เพิ่มได้เมื่ออยากใช้รุ่นที่ใหม่กว่าหรือค่าที่ ffmpeg ส่งให้ไม่ได้\nก่อนรับ โปรแกรมลองเข้ารหัสภาพสั้น ๆ ให้ดูว่าใช้ได้จริง ใช้เวลาไม่กี่วินาที"
                }
              </Phr>
            </p>
          </div>
        )}
        {trying && (
          <div className="ex-slot ex-strip" role="status" data-ex-trying>
            <span className="spinner" />
            <span className="ex-phase" title={trying.path}>
              {trying.phase}
            </span>
            <button
              type="button"
              className="btn btn-bad btn-sm"
              aria-disabled={trying.stopping || undefined}
              onClick={() => void stopTrying().catch((e: unknown) => bad(e, "ยกเลิกไม่ได้"))}
              data-ex-stop
            >
              <IbStop size={12} />
              {trying.stopping ? "กำลังยกเลิก…" : "ยกเลิก"}
            </button>
          </div>
        )}
        {failed && (
          <div className="ex-slot ex-strip bad" role="alert" data-ex-why>
            <CardIcon kind="bad" />
            <div>
              <b title={failed.path}>ใช้ {fileOf(failed.path)} ไม่ได้</b>
              <Phr>{failed.why}</Phr>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="ปิดเหตุผลนี้"
              title="ปิด"
              onClick={closeFailed}
              data-ex-why-close
            >
              <IcClose size={15} />
            </button>
          </div>
        )}
      </div>
      {error && (
        <div className="stat bad" role="alert" data-ex-error>
          <CardIcon kind="bad" />
          <div>
            อ่านรายชื่อตัวเข้ารหัสไม่ได้ {error}
            <button type="button" className="latlink" onClick={() => void refreshExes()}>
              <IcRefresh size={13} /> ลองใหม่
            </button>
          </div>
        </div>
      )}
      {list ? (
        <ExeTable
          list={list}
          defaults={defaults}
          trying={trying}
          doIt={{
            setDefault,
            retry: (exe) => void add(exe.path),
            find: () => void pickEncoderExe().then(add),
            open: (exe) => void api.revealMovie(exe.path).catch((e: unknown) => bad(e, "เปิดโฟลเดอร์ไม่ได้")),
            remove: setRemoving,
          }}
        />
      ) : (
        !error && <ExeWaiting />
      )}
      {removing && (
        <ExeRemove
          exe={removing}
          isDefault={defaults[removing.codec] === removing.id}
          go={() => remove(removing)}
          close={() => setRemoving(null)}
        />
      )}
    </div>
  );
}
