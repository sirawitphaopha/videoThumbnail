/* สิ่งที่ทำกับไฟล์ที่แปลงได้ ชื่อ ไอคอน และเหตุที่กดไม่ได้ (BUGS ข้อ 1105) · ปุ่มในแผงกับเมนูคลิกขวาใช้รายการเดียวกัน
   ชื่ออยู่ทะเบียนกลาง lib/ctxLabels.json แก้ที่นั่นแล้วเปลี่ยนทั้งสองที่ */
import {
  IbCross,
  IbPlay,
  IbTrash,
  IcAdult,
  IcBitrate,
  IcCompare,
  IcFolder,
  IcInfo,
  IcLayers,
  IcRefresh,
  IcShelf,
} from "../../../components/icons";
import type { EncodedItem } from "../../../lib/api";
import { L } from "../../../lib/ctxLabels";
import { awayWhy, fileAway, sourceAway } from "../../../lib/encode/shelf";

export type ActId = "play" | "folder" | "shelf" | "use" | "again" | "bitrate" | "info" | "compare" | "forget" | "trash";
export type ShelfAct = {
  id: ActId;
  label: string;
  icon: React.ReactNode;
  /** เหตุที่กดไม่ได้ null คือกดได้ */
  why: string | null;
  bad?: boolean;
  /** ชื่อยาว ในแผงกินเต็มแถว */
  wide?: boolean;
};

const S = 15;
/** ไฟล์ขึ้นชั้นของคลังต้นทาง ชื่อปุ่มจึงบอกว่าคลังไหน */
function shelfLabel({ adult, onShelf }: EncodedItem): string {
  if (adult) return onShelf ? L("madeDownAdult") : L("madeUpAdult");
  return onShelf ? L("madeDown") : L("madeUp");
}

function againWhy(it: EncodedItem): string | null {
  const away = sourceAway(it);
  if (away && it.trashed) return "ต้นฉบับอยู่ในถังขยะ กู้คืนจากถังขยะของ Windows ก่อน";
  return awayWhy(away, it.src, "ต้นฉบับ");
}

/** เป็นพวก เมนูคลิกขวาคั่นด้วยเส้น · ดูไฟล์ ขึ้นชั้น แปลงต่อ และเอาออก */
export function actsOf(it: EncodedItem): ShelfAct[][] {
  const lost = awayWhy(fileAway(it), it.path);
  return [
    [
      { id: "play", label: L("play2"), icon: <IbPlay size={S} />, why: lost },
      { id: "folder", label: L("reveal"), icon: <IcFolder size={S} />, why: lost },
      { id: "bitrate", label: L("bitrate"), icon: <IcBitrate size={S} />, why: lost },
      { id: "info", label: L("info"), icon: <IcInfo size={S} />, why: lost },
    ],
    [
      {
        id: "shelf",
        label: shelfLabel(it),
        icon: it.adult ? <IcAdult size={S} /> : <IcShelf size={S} />,
        // เอาลงไม่ต้องใช้ไฟล์
        why: it.onShelf ? null : lost,
        wide: true,
      },
    ],
    [
      { id: "use", label: L("madeUse"), icon: <IcLayers size={S} />, why: null, wide: true },
      {
        id: "compare",
        label: L("compareFrames"),
        icon: <IcCompare size={S} />,
        why: lost ?? awayWhy(sourceAway(it), it.src, "ต้นฉบับ"),
        wide: true,
      },
      { id: "again", label: L("madeAgain"), icon: <IcRefresh size={S} />, why: againWhy(it), wide: true },
    ],
    [
      { id: "forget", label: L("forget"), icon: <IbCross size={S} />, why: null, bad: true },
      { id: "trash", label: L("madeTrash"), icon: <IbTrash size={S} />, why: lost, bad: true },
    ],
  ];
}
