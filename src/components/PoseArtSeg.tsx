/* เลือกว่าที่แสดงท่าใช้รูปจากวิดีโอหรือภาพวาด ค่าเดียวทั้งโปรแกรม (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.90) · อยู่บนเมนูท่ากับหน้าตั้งค่า */
import { TAG_SET_DEFAULT } from "../lib/api";
import { useSettings } from "../lib/settings";
import { IcFrames, IcPoster } from "./icons";
import { Seg } from "./ui";

export default function PoseArtSeg() {
  const { settings, update } = useSettings(),
    set = { ...TAG_SET_DEFAULT, ...settings?.filmTag };
  return (
    <Seg
      small
      label="รูปของท่า"
      value={set.art}
      onChange={(art) => void update({ filmTag: { ...set, art } })}
      options={[
        {
          value: "video",
          label: (
            <>
              <IcFrames size={14} /> รูปจากวิดีโอ
            </>
          ),
        },
        {
          value: "drawing",
          label: (
            <>
              <IcPoster size={14} /> ภาพวาด
            </>
          ),
        },
      ]}
    />
  );
}
