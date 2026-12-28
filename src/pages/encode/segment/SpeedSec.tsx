/* หัวข้อความเร็ว เลือกว่าจะแบ่งเรื่องเป็นท่อนไหม แล้วบอกว่าจะแบ่งจริงหรือไม่เพราะอะไร (แผน encode ชั้น 5.1) */
import { IbCross, IbTick, IbWand, IcInfo } from "../../../components/icons";
import { IcDouble, IcGrew, IcNothing, IcSegments, IcWarn } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { Phr, Skel } from "../../../components/ui";
import type { SegmentMode } from "../../../lib/api/segments";
import { goesOn, segmentView, type SegmentLine } from "../../../lib/encode/segments";
import { tip } from "../../../lib/tips";
import Picks, { type PickOption } from "../score/Picks";
import Sec from "../Sec";
import type { EncodePg } from "../useEncodePage";

const MARK: Record<SegmentLine["kind"], React.ReactNode> = {
  on: <IbTick size={14} />,
  off: <IcNothing size={14} />,
  cannot: <IcWarn size={14} />,
  unknown: <IcInfo size={14} />,
};

export default function SpeedSec({ pg }: { pg: EncodePg }) {
  const { items } = pg.target,
    { mode, block, lines, grows } = segmentView(items, pg.segments),
    none = items.length ? null : "เพิ่มไฟล์เข้าคิวก่อน จึงเลือกได้ว่าจะแบ่งท่อนไหม",
    kept = items.filter(goesOn).length;
  const ways: PickOption<SegmentMode | "">[] = [
    {
      value: "auto",
      icon: <IbWand size={13} />,
      text: "อัตโนมัติ",
      title: "แบ่งให้เองเมื่อคาดว่าใช้เวลาเกินหนึ่งชั่วโมง",
      off: none,
    },
    {
      value: "on",
      icon: <IbTick size={13} />,
      text: "เปิด",
      title: "แบ่งทุกเรื่องที่แบ่งได้ แม้เป็นเรื่องสั้น",
      off: none ?? block,
    },
    { value: "off", icon: <IbCross size={13} />, text: "ปิด", title: "ทำรวดเดียวทั้งเรื่อง", off: none },
  ];
  return (
    <Sec icon={<IcDouble size={15} />} title="ความเร็ว" data-enc-speed="">
      <div className="enc-qrow">
        <span className="enc-qlabel">
          <IcSegments size={14} />
          แบ่งท่อน
          <InfoTip title="แบ่งท่อน" tip={tip("encode.segments")} />
        </span>
        <Picks
          label="แบ่งท่อน"
          mark="data-enc-seg"
          options={ways}
          value={none ? "" : (mode ?? "")}
          onPick={(way) => way && pg.setSegments(way)}
        />
      </div>
      <div className="seg-say" role="status" data-seg-say>
        {none ? (
          <Line kind="unknown" text={none} />
        ) : lines ? (
          lines.map((l) => <Line key={l.text} {...l} />)
        ) : (
          <Skel w="78%" h={12} />
        )}
        {grows && (
          <p className="seg-line grow" data-seg-grow>
            <IcGrew size={14} />
            <span>ไฟล์อาจใหญ่ขึ้นเล็กน้อย</span>
          </p>
        )}
        {kept > 0 && (
          <p className="seg-line cannot" data-seg-keepnote>
            <IcWarn size={14} />
            <span>
              <Phr>{`${items.length > 1 ? `${kept} เรื่อง` : ""}มีท่อนที่เสร็จแล้วเก็บไว้  แก้ค่าของภาพแล้วต้องทำใหม่ทั้งเรื่อง แก้กลับแล้วทำต่อได้`}</Phr>
            </span>
          </p>
        )}
      </div>
    </Sec>
  );
}

const Line = ({ kind, text }: SegmentLine) => (
  <p className={`seg-line ${kind}`} data-kind={kind} data-seg-line>
    {MARK[kind]}
    <span>
      <Phr>{text}</Phr>
    </span>
  </p>
);
