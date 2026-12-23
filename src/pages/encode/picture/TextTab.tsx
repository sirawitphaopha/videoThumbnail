/* หมวดซับและข้อความ ฝังซับ โลโก้ ข้อความ รหัสเวลา (BUGS ข้อ 1074 · รายงานข้อ 7.4.14 18.6.6) */
import type { DdOption } from "../../../components/dropdown/types";
import { IbMovePos, IbResample, IcFile, IcSubtitle } from "../../../components/icons";
import { IcAlpha, IcLogo, IcNothing, IcTimecode, IcWords } from "../../../components/icons/encode";
import ThaiInput from "../../../components/ThaiInput";
import type { Burn, PictureFilters, SourceSub } from "../../../lib/api";
import { subKept } from "../../../lib/encode/describe";
import { ftName } from "../../../lib/ftypes";
import { langName } from "../../../lib/langs";
import { tip } from "../../../lib/tips";
import { pickPictureFile } from "../pick";
import Sec from "../Sec";
import { Said } from "./CropTab";
import FileFld, { fileName } from "./FileFld";
import Fld, { FlagFld, PartFld, PickFld, SlideFld } from "./Fld";
import OneOnly from "./OneOnly";
import { CORNERS } from "./picMarks";
import type { Pic } from "./usePicture";

const LOGO: NonNullable<PictureFilters["logo"]> = { path: "", corner: "tr", size: 12, alpha: 1 };
const TEXT: NonNullable<PictureFilters["text"]> = { value: "", corner: "bl", size: 5, timecode: false };
const percent = (v: number) => `${Math.round(v * 100)}%`;

export default function TextTab({ pic }: { pic: Pic }) {
  const { draft, setFilter, many } = pic,
    { logo, text } = draft.filters,
    l = logo ?? LOGO,
    t = text ?? TEXT,
    noLogo = !logo && "เลือกไฟล์โลโก้ก่อน",
    noText = !text && "พิมพ์ข้อความหรือเปิดรหัสเวลาก่อน",
    setLogo = (patch: Partial<typeof LOGO>) => setFilter({ logo: { ...l, ...patch } }),
    setText = (patch: Partial<typeof TEXT>) => setFilter({ text: { ...t, ...patch } });
  return (
    <>
      <Sec icon={<IcSubtitle size={15} />} title="ฝังซับลงภาพ" tip={tip("encode.pic.burn")}>
        {many ? <OneOnly what="แทร็กซับของแต่ละเรื่องไม่เหมือนกัน" how="ฝังซับ" /> : <BurnFld pic={pic} />}
      </Sec>
      <Sec icon={<IcLogo size={15} />} title="โลโก้">
        <FileFld
          f="logo.path"
          kind="logo"
          icon={<IcFile size={14} />}
          label="ไฟล์รูป"
          what="โลโก้"
          path={l.path}
          onChange={(path) => setLogo({ path })}
        />
        <PickFld
          f="logo.corner"
          icon={<IbMovePos size={14} />}
          label="ตำแหน่ง"
          off={noLogo}
          value={l.corner}
          options={CORNERS}
          onChange={(corner) => setLogo({ corner })}
        />
        <SlideFld
          f="logo.size"
          icon={<IbResample size={14} />}
          label="ความกว้าง"
          off={noLogo}
          value={l.size}
          min={1}
          max={100}
          unit="%"
          onChange={(size) => setLogo({ size })}
        />
        <PartFld
          f="logo.alpha"
          icon={<IcAlpha size={14} />}
          label="ความทึบ"
          off={noLogo}
          value={l.alpha}
          say={percent}
          onChange={(alpha) => setLogo({ alpha })}
        />
      </Sec>
      <Sec icon={<IcWords size={15} />} title="ข้อความบนภาพ">
        <Fld f="text.value" icon={<IcWords size={14} />} label="ข้อความ">
          <ThaiInput
            value={t.value}
            label="ข้อความบนภาพ"
            placeholder="พิมพ์ข้อความ"
            fontSize={13.5}
            onChange={(value) => setText({ value })}
          />
        </Fld>
        <FlagFld
          f="text.timecode"
          icon={<IcTimecode size={14} />}
          label="รหัสเวลา"
          tip={tip("encode.pic.timecode")}
          on={t.timecode}
          onChange={(timecode) => setText({ timecode })}
        />
        <PickFld
          f="text.corner"
          icon={<IbMovePos size={14} />}
          label="ตำแหน่ง"
          off={noText}
          value={t.corner}
          options={CORNERS}
          onChange={(corner) => setText({ corner })}
        />
        <SlideFld
          f="text.size"
          icon={<IbResample size={14} />}
          label="ความสูง"
          off={noText}
          value={t.size}
          min={1}
          max={100}
          unit="%"
          onChange={(size) => setText({ size })}
        />
      </Sec>
    </>
  );
}

const FILE = "file";
const subName = (s: SourceSub, i: number) => `ซับ ${i + 1} ${langName(s.lang || "und")} ${ftName("sub", s.codec)}`;

/** แทร็กในหนังหรือไฟล์นอก · เลือกไฟล์นอกแล้วกดยกเลิกในกล่องของ Windows ค่าเดิมยังอยู่ */
function BurnFld({ pic }: { pic: Pic }) {
  const { draft, edit, src, it } = pic,
    { burn } = draft,
    set = (next: Burn | null) => edit((d) => ({ ...d, burn: next })),
    kept = burn?.kind === "track" && !!it && subKept(it, burn.stream);
  const options: DdOption<string>[] = [
    { value: "", label: "ไม่ฝัง", icon: <IcNothing size={14} /> },
    ...(src?.subs ?? []).map((s, i) => ({
      value: String(s.stream),
      label: subName(s, i),
      note: s.title || undefined,
      icon: <IcSubtitle size={14} />,
    })),
    {
      value: FILE,
      label: burn?.kind === "file" ? fileName(burn.path) : "เลือกไฟล์ซับจากเครื่อง",
      icon: <IcFile size={14} />,
    },
  ];
  const choose = async (v: string) => {
    if (v !== FILE) return set(v ? { kind: "track", stream: Number(v) } : null);
    const path = await pickPictureFile("burn");
    if (path) set({ kind: "file", path });
  };
  return (
    <>
      <PickFld
        f="burn"
        icon={<IcSubtitle size={14} />}
        label="ซับ"
        off={!src && "ขึ้นเมื่อเลือกเรื่องที่อ่านไฟล์เสร็จแล้ว"}
        full={burn?.kind === "file" ? burn.path : undefined}
        value={!burn ? "" : burn.kind === "file" ? FILE : String(burn.stream)}
        options={options}
        onChange={(v) => void choose(v)}
      />
      {kept && <Said kind="info" text={"แทร็กซับนี้ยังเก็บไว้ในไฟล์ใหม่ด้วย\nเปิดซับตอนดูแล้วจะเห็นซ้อนกันสองชั้น"} />}
    </>
  );
}
