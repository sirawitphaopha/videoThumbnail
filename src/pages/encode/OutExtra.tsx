/* สองแถวในหัวข้อ ไฟล์จะออกมาเป็น แบ่งไฟล์ตามขนาด กับป้ายสามมิติและ 360 องศา (แผน encode ชั้น 5.3) */
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { IbEye, IbPencil, IbSplit, IcFile } from "../../components/icons";
import { IcGlobe, IcNothing } from "../../components/icons/encode";
import { VIEWS, viewName, viewOff, type ViewSeen, type ViewSet } from "../../lib/encode/views";
import { tip } from "../../lib/tips";
import NumBox from "./NumBox";
import type { EncodePg } from "./useEncodePage";

/** ขนาดที่คนใช้จริง 0 คือไม่แบ่ง */
const SIZES: [number, string][] = [
  [0, "ไฟล์เดียว"],
  [700, "ไฟล์ละ 700 MB"],
  [2000, "ไฟล์ละ 2 GB"],
  [4000, "ไฟล์ละ 4 GB"],
  [8000, "ไฟล์ละ 8 GB"],
];
const OWN = "own";
const sizeMark = (v: string) =>
  v === OWN ? <IbPencil size={13} /> : v === "0" ? <IcFile size={13} /> : <IbSplit size={13} />;
const viewMark = (v: ViewSet | ViewSeen) =>
  v === "" || v === "none" ? (
    <IcNothing size={13} />
  ) : v.startsWith("360") ? (
    <IcGlobe size={13} />
  ) : (
    <IbEye size={13} />
  );

export function SplitRow({ pg }: { pg: EncodePg }) {
  const { spec } = pg.target.chosen,
    mb = spec.splitMb ?? 0;
  // กล่องอื่นแบ่งไม่ได้ ตั้งค้างไว้แล้วเปลี่ยนกล่อง แถวยังอยู่ให้เอาออก
  if (spec.container !== "mkv" && !mb) return null;
  const known = SIZES.some(([size]) => size === mb),
    set = (splitMb: number) => pg.setSpec((s) => ({ ...s, splitMb }));
  return (
    <div className="enc-outrow" data-enc-out="split">
      <dt>
        <IbSplit size={14} />
        แบ่งไฟล์
        <InfoTip title="แบ่งไฟล์" tip={tip("encode.split")} />
      </dt>
      <dd>
        <span className="enc-box" data-enc-split>
          <Dropdown
            stretch
            portal
            label="แบ่งไฟล์"
            icon={sizeMark(known ? String(mb) : OWN)}
            value={known ? String(mb) : OWN}
            options={[
              ...SIZES.map(([size, label]) => ({ value: String(size), label, icon: sizeMark(String(size)) })),
              { value: OWN, label: "กำหนดเอง", icon: sizeMark(OWN) },
            ]}
            onChange={(v) => set(v === OWN ? 1500 : Number(v))}
          />
        </span>
        {!known && (
          <NumBox
            value={mb}
            min={10}
            max={100_000}
            unit="MB"
            label="ขนาดต่อไฟล์"
            onCommit={set}
            mark="data-enc-splitmb"
          />
        )}
      </dd>
    </div>
  );
}

export function ViewRow({ pg }: { pg: EncodePg }) {
  const { items, chosen } = pg.target,
    set = items.map((x) => x.job.view ?? ""),
    seen = [...new Set(items.map((x) => x.source?.video.view ?? ""))],
    first = set[0] ?? "",
    // ตั้งไว้ไม่เหมือนกัน ไม่บอกว่าเป็นค่าไหน
    mixed = set.some((v) => v !== first);
  if (!items.length) return null;
  const follow = seen.length === 1 ? `ตามต้นฉบับ ${viewName(seen[0]!)}` : "ตามต้นฉบับ";
  return (
    <div className="enc-outrow" data-enc-out="view">
      <dt>
        <IbEye size={14} />
        ป้ายภาพ
        <InfoTip title="ป้ายภาพ" tip={tip("encode.view")} />
      </dt>
      <dd>
        <span className="enc-box" data-enc-view>
          <Dropdown
            stretch
            portal
            label="ป้ายภาพ"
            icon={viewMark(mixed ? "" : first || seen[0]!)}
            value={mixed ? "mixed" : first || "src"}
            options={[
              { value: "src", label: follow, icon: viewMark(seen[0]!) },
              ...VIEWS.map((v) => ({
                value: v,
                label: viewName(v),
                icon: viewMark(v),
                off: viewOff(v, chosen.spec.container) ?? undefined,
              })),
            ]}
            display={(o) => (mixed ? "แต่ละเรื่องไม่เหมือนกัน" : (o?.label ?? follow))}
            onChange={(v) => pg.setView(v === "src" ? "" : (v as ViewSet))}
          />
        </span>
      </dd>
    </div>
  );
}
