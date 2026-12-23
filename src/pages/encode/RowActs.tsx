/* ปุ่มของเรื่องหนึ่งในคิว มีเฉพาะที่ทำได้ในสภาพนั้น (BUGS ข้อ 1069) */
import { IbCross, IbPlay, IbStop, IbTrash, IcExternal, IcFolder, IcRefresh } from "../../components/icons";
import type { EncodeItem } from "../../lib/api";

export type RowDo = {
  start: (id: string) => void;
  stop: (id: string) => void;
  retry: (id: string) => void;
  remove: (id: string) => void;
  open: (path: string) => void;
  folder: (path: string) => void;
  /** เปิดหน้าต่างยืนยันก่อน ไม่ลบทันที */
  trash: (id: string) => void;
};

type Act = {
  /** ป้ายที่ตัวตรวจใช้หา เขียนชื่อเต็มไว้ให้ค้นเจอ */
  mark: string;
  label: string;
  icon: React.ReactNode;
  run: () => void;
  bad?: boolean;
};

function actsOf(it: EncodeItem, d: RowDo): Act[] {
  const remove: Act = {
    mark: "data-enc-remove",
    label: "เอาออกจากคิว ไฟล์ในเครื่องไม่ถูกแตะ",
    icon: <IbCross size={14} />,
    run: () => d.remove(it.id),
    bad: true,
  };
  if (it.state === "work")
    return [
      {
        mark: "data-enc-stopone",
        label: "หยุดเรื่องนี้ทันที ไฟล์ที่ทำค้างจะถูกลบ",
        icon: <IbStop size={13} />,
        run: () => d.stop(it.id),
        bad: true,
      },
    ];
  if (it.bad)
    return [
      { mark: "data-enc-retry", label: "อ่านไฟล์นี้ใหม่", icon: <IcRefresh size={14} />, run: () => d.retry(it.id) },
      remove,
    ];
  if (it.state === "done" && it.result) {
    const { path, damaged } = it.result;
    return [
      { mark: "data-enc-open", label: "เปิดไฟล์ใหม่", icon: <IcExternal size={14} />, run: () => d.open(path) },
      {
        mark: "data-enc-folder",
        label: "เปิดโฟลเดอร์ที่เก็บไฟล์ใหม่",
        icon: <IcFolder size={14} />,
        run: () => d.folder(path),
      },
      // ต้นฉบับมีจุดเสีย เก็บไว้เผื่อกู้ได้ ไฟล์ใหม่ภาพไม่ครบ
      ...(it.trashed || damaged
        ? []
        : [
            {
              mark: "data-enc-trash",
              label: "ส่งไฟล์ต้นฉบับลงถังขยะ",
              icon: <IbTrash size={14} />,
              run: () => d.trash(it.id),
              bad: true,
            },
          ]),
      { ...remove, bad: false },
    ];
  }
  if (it.state === "stop")
    return [
      { mark: "data-enc-retry", label: "ให้กลับไปรอในคิว", icon: <IcRefresh size={14} />, run: () => d.retry(it.id) },
      remove,
    ];
  if (it.state === "wait" && it.source)
    return [{ mark: "data-enc-one", label: "เริ่มเรื่องนี้", icon: <IbPlay size={14} />, run: () => d.start(it.id) }, remove];
  return [remove];
}

export default function RowActs({ it, doIt }: { it: EncodeItem; doIt: RowDo }) {
  return (
    <div className="encrow-acts">
      {actsOf(it, doIt).map((a) => (
        <button
          key={a.mark}
          type="button"
          className={"ib" + (a.bad ? " bad" : "")}
          aria-label={`${a.label} ${it.title}`}
          title={a.label}
          onClick={a.run}
          {...{ [a.mark]: "" }}
        >
          {a.icon}
        </button>
      ))}
    </div>
  );
}
