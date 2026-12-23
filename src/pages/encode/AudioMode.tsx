/* ปุ่มสามปุ่มของเสียง คัดลอก แปลง เอาออก ใช้ทั้งทีละแทร็กและทั้งคิว (BUGS ข้อ 1069 · รายงานข้อ 18.3.1)
   กดแปลงแล้วเปิดแผงแปลงเสียงตัวเดิม ค่าเปลี่ยนเมื่อกดใช้ค่านี้ในแผงเท่านั้น */
import { IcSettings } from "../../components/icons";
import { Seg } from "../../components/ui";
import type { AudioRule } from "../../lib/api";
import { soundText } from "../../lib/encode/describe";
import { marked, modeMark } from "./marks";

type Props = {
  rule: AudioRule;
  label: string;
  onMode: (mode: "copy" | "none") => void;
  onPanel: () => void;
};

export const AudioSeg = ({ rule, label, onMode, onPanel }: Props) => (
  <Seg
    small
    label={label}
    value={rule.mode}
    onChange={(m) => (m === "convert" ? onPanel() : onMode(m))}
    options={[
      { value: "copy", label: marked(modeMark("copy"), "คัดลอก") },
      { value: "convert", label: marked(modeMark("convert"), "แปลง") },
      { value: "none", label: marked(modeMark("none"), "เอาออก") },
    ]}
  />
);

/** แปลงเป็นอะไร กดเพื่อแก้ในแผง */
export const SoundBtn = ({ rule, onPanel, mark }: Pick<Props, "rule" | "onPanel"> & { mark: `data-${string}` }) =>
  rule.mode === "convert" ? (
    <button type="button" className="enc-link" onClick={onPanel} title="เปิดแผงตั้งค่าแปลงเสียง" {...{ [mark]: "" }}>
      <IcSettings size={13} />
      <span data-elip>
        {soundText(rule.spec)}
        {rule.alsoCopy ? " คู่กับแทร็กเดิม" : ""}
      </span>
    </button>
  ) : null;
