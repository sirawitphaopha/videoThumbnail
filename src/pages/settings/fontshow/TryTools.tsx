/* หน้าโชว์ฟอนต์ แถวปุ่มของช่องลองพิมพ์ น้ำหนัก เอียง จัดข้อความ ทิศ และระยะอักษรญี่ปุ่น (BUGS ข้อ 1036) */
import { IbFont, IbItalic } from "../../../components/icons";
import {
  IbAlignCenter,
  IbAlignLeft,
  IbAlignRight,
  IbSpaceFull,
  IbSpaceTight,
  IbTextAcross,
  IbTextDown,
} from "../../../components/icons/text";
import InfoTip from "../../../components/InfoTip";
import { Seg } from "../../../components/ui";
import { weightName, weightsOf, type FontFacts } from "../../../lib/fontShow/facts";
import { tip } from "../../../lib/tips";

export type TryLook = { w: number; italic: boolean; align: "left" | "center" | "right"; down: boolean; tight: boolean };

export default function TryTools({
  f,
  look,
  set,
}: {
  f: FontFacts;
  look: TryLook;
  set: (p: Partial<TryLook>) => void;
}) {
  const up = weightsOf(f, false),
    slanted = weightsOf(f, true);
  return (
    <div className="fs-ctl">
      <div className="fs-weights" role="group" aria-label="น้ำหนัก">
        {up.map((x) => (
          <button
            key={x}
            type="button"
            className={"fs-chip" + (x === look.w ? " on" : "")}
            aria-pressed={x === look.w}
            data-fs-w={x}
            onClick={() => set({ w: x })}
          >
            {weightName(x)} {x}
          </button>
        ))}
      </div>
      <Seg
        small
        label="ตั้งตรงหรือเอียง"
        value={look.italic ? "i" : "n"}
        onChange={(v) => set({ italic: v === "i" })}
        options={[
          {
            value: "n",
            label: (
              <>
                <IbFont size={14} />
                ตั้งตรง
              </>
            ),
          },
          {
            value: "i",
            label: (
              <>
                <IbItalic size={14} />
                เอียง
              </>
            ),
            off: slanted.length ? undefined : "ฟอนต์นี้ไม่มีตัวเอียง",
          },
        ]}
      />
      <Seg
        small
        label="จัดข้อความ"
        value={look.align}
        onChange={(align) => set({ align })}
        options={[
          {
            value: "left",
            label: (
              <>
                <IbAlignLeft size={14} />
                ซ้าย
              </>
            ),
          },
          {
            value: "center",
            label: (
              <>
                <IbAlignCenter size={14} />
                กลาง
              </>
            ),
          },
          {
            value: "right",
            label: (
              <>
                <IbAlignRight size={14} />
                ขวา
              </>
            ),
          },
        ]}
      />
      {f.vertical && (
        <Seg
          small
          label="ทิศของข้อความ"
          value={look.down ? "v" : "h"}
          onChange={(v) => set({ down: v === "v" })}
          options={[
            {
              value: "h",
              label: (
                <>
                  <IbTextAcross size={14} />
                  แนวนอน
                </>
              ),
            },
            {
              value: "v",
              label: (
                <>
                  <IbTextDown size={14} />
                  แนวตั้ง
                </>
              ),
            },
          ]}
        />
      )}
      {f.gpos.includes("palt") && (
        <span className="fs-palt">
          <Seg
            small
            label="ระยะอักษรญี่ปุ่น"
            value={look.tight ? "p" : "f"}
            onChange={(v) => set({ tight: v === "p" })}
            options={[
              {
                value: "f",
                label: (
                  <>
                    <IbSpaceFull size={14} />
                    เต็มช่อง
                  </>
                ),
              },
              {
                value: "p",
                label: (
                  <>
                    <IbSpaceTight size={14} />
                    ชิดตามรูป
                  </>
                ),
              },
            ]}
          />
          <InfoTip title="ระยะอักษรญี่ปุ่น" tip={tip("fontshow.PALT")} />
        </span>
      )}
    </div>
  );
}
