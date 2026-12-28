/* ปุ่มของเรื่องหนึ่งในคิว มีเฉพาะที่ทำได้ในสภาพนั้น (BUGS ข้อ 1069) */
import { IbCross, IbPlay, IbStop, IbTrash, IcExternal, IcFolder, IcRefresh } from "../../components/icons";
import { IcHalt } from "../../components/icons/encode";
import type { EncodeItem } from "../../lib/api";
import { useSplitting } from "../../lib/encode/queue";
import { proofWhy } from "../../lib/encode/proof";
import { goesOn, keptOf } from "../../lib/encode/segments";

export type RowDo = {
  start: (id: string) => void;
  stop: (id: string) => void;
  retry: (id: string) => void;
  remove: (id: string) => void;
  open: (path: string) => void;
  folder: (path: string) => void;
  /** เปิดหน้าต่างยืนยันก่อน ไม่ลบทันที */
  trash: (id: string) => void;
  /** ลบท่อนที่เก็บไว้ เปิดหน้าต่างยืนยันก่อน */
  dropSegments: (id: string) => void;
  /** พักคิวหลังเรื่องนี้ */
  halt: (id: string, on: boolean) => void;
};

type Act = {
  /** ป้ายที่ตัวตรวจใช้หา เขียนชื่อเต็มไว้ให้ค้นเจอ */
  mark: string;
  label: string;
  icon: React.ReactNode;
  run: () => void;
  bad?: boolean;
  /** ปุ่มเปิดปิด เปิดอยู่ไหม */
  on?: boolean;
  /** เหตุที่กดไม่ได้ null คือกดได้ */
  why?: string | null;
};

/** split คือกำลังทำแบบแบ่งท่อน หยุดแล้วท่อนที่เสร็จไม่หาย */
function actsOf(it: EncodeItem, d: RowDo, split: boolean): Act[] {
  const kept = keptOf(it),
    remove: Act = {
      mark: "data-enc-remove",
      label: kept ? "เอาออกจากคิว ท่อนที่เก็บไว้ถูกลบ ต้นฉบับไม่ถูกแตะ" : "เอาออกจากคิว ไฟล์ในเครื่องไม่ถูกแตะ",
      icon: <IbCross size={14} />,
      run: () => d.remove(it.id),
      bad: true,
    };
  if (it.state === "work")
    return [
      {
        mark: "data-enc-stopone",
        label: split ? "หยุดเรื่องนี้ทันที ท่อนที่เสร็จแล้วเก็บไว้ทำต่อ" : "หยุดเรื่องนี้ทันที ไฟล์ที่ทำค้างจะถูกลบ",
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
    const { path, damaged, proof } = it.result;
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
              why: proofWhy(proof),
            },
          ]),
      { ...remove, bad: false },
    ];
  }
  if (it.state === "stop")
    return [
      {
        mark: "data-enc-retry",
        label: goesOn(it) ? "ให้กลับไปรอในคิว แล้วทำต่อจากท่อนที่เหลือ" : "ให้กลับไปรอในคิว",
        icon: <IcRefresh size={14} />,
        run: () => d.retry(it.id),
      },
      remove,
    ];
  if (it.state === "wait" && it.source)
    return [
      { mark: "data-enc-one", label: "เริ่มเรื่องนี้", icon: <IbPlay size={14} />, run: () => d.start(it.id) },
      {
        mark: "data-enc-halt",
        label: it.halt ? "เลิกพักหลังเรื่องนี้" : "พักคิวหลังเรื่องนี้ แล้วรอให้กดทำต่อ",
        icon: <IcHalt size={14} />,
        run: () => d.halt(it.id, !it.halt),
        on: !!it.halt,
      },
      remove,
    ];
  return [remove];
}

export default function RowActs({ it, doIt }: { it: EncodeItem; doIt: RowDo }) {
  const split = useSplitting([it.id]);
  return (
    <div className="encrow-acts">
      {actsOf(it, doIt, split).map((a) => (
        <button
          key={a.mark}
          type="button"
          className={"ib" + (a.bad ? " bad" : "") + (a.on ? " on" : "")}
          aria-pressed={a.on}
          aria-disabled={!!a.why || undefined}
          aria-label={`${a.label} ${it.title}${a.why ? ` กดไม่ได้ ${a.why}` : ""}`}
          title={a.why ?? a.label}
          onClick={() => !a.why && a.run()}
          {...{ [a.mark]: "" }}
        >
          {a.icon}
        </button>
      ))}
    </div>
  );
}
