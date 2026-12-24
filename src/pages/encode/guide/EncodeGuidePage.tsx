/* คู่มือ encode เมนูย่อยใต้ encode (แผน encode ชั้น 3.1 · รายงานข้อ 18.6.9)
   ความหมายของทุกค่ามาจากข้อมูลชุดเดียวกับหน้าตั้งค่าละเอียดและกล่อง ⓘ ไม่มีข้อความเขียนซ้ำในหน้านี้ */
import { useEffect, useState } from "react";
import GuidePage from "../../../components/guide/GuidePage";
import {
  IbFilm,
  IbProps,
  IbResample,
  IbTable,
  IbTools,
  IcCompare,
  IcFilter,
  IcFrames,
  IcGraph,
  IcInfo,
  IcLayers,
  IcPalette,
  IcSubtitle,
} from "../../../components/icons";
import {
  IcAdjust,
  IcArchive,
  IcDevice,
  IcDisc,
  IcFlicker,
  IcFound,
  IcGauge,
  IcInterlace,
  IcSharp,
} from "../../../components/icons/encode";
import { IcCard, IcCodec, IcGame, IcPhone, IcTag } from "../../../components/icons/guide";
import { Phr } from "../../../components/ui";
import { ENCODE_PRESETS, gpuParams } from "../../../lib/encode/data";
import { ENCODE_DEVICES, encodeFields } from "../../../lib/encode/fields";
import { bookOf, type GuideBook, type GuideItem, type GuidePart } from "../../../lib/encode/guide";
import { useEncodeAsk } from "../../../lib/encode/guideAsk";
import { BASICS, FILTERS, deviceBook, presetBook, toolBook, type TipItem } from "../../../lib/encode/guideBooks";
import { groupMark } from "../adv/advMarks";
import { IcLab } from "../lab/labMarks";
import { groupMark as presetMark } from "../marks";

/** เรียงตามที่ใช้บ่อย ตัวที่คนรู้จักขึ้นก่อน */
const CPU = [
    ["x265", "x265"],
    ["x264", "x264"],
    ["svt-av1", "SVT-AV1"],
    ["aom", "libaom"],
    ["rav1e", "rav1e"],
    ["vvenc", "vvenc"],
  ] as const,
  CARDS = ["hevc", "h264", "av1"].flatMap((kind) =>
    [
      ["nvenc", "NVIDIA"],
      ["amf", "AMD"],
      ["qsv", "Intel"],
    ].map(
      ([id, brand]) => [`${kind}_${id}`, `${brand} ${{ hevc: "H.265", h264: "H.264", av1: "AV1" }[kind]}`] as const,
    ),
  );
const SHELVES = [
  { title: "", ids: ["basics", "presets", "filters", "devices"] },
  { title: "ใช้ซีพียู", Mark: IcCodec, ids: CPU.map(([id]) => id) },
  { title: "ใช้การ์ดจอ", Mark: IcCard, ids: [...CARDS.map(([id]) => id), "cards"] },
];
const ICONS = {
  basics: IcInfo,
  presets: IcLayers,
  filters: IcAdjust,
  devices: IcDevice,
  cards: IbTools,
  ...Object.fromEntries(CPU.map(([id]) => [id, IcCodec])),
  ...Object.fromEntries(CARDS.map(([id]) => [id, IcCard])),
};
/** บทของเล่มที่ไม่ใช่ค่าของตัวเข้ารหัส */
const PART: Record<string, typeof IcInfo> = {
  เลือกให้ตรงงาน: IcFound,
  คุณภาพกับขนาดไฟล์: IcGauge,
  ภาพ: IbFilm,
  เสียงที่แปลง: IcGraph,
  คิว: IcLayers,
  ลองค่าและคะแนนภาพ: IcLab,
  ตัวเข้ารหัสต้นฉบับ: IcCodec,
  ชั้นไฟล์ที่แปลง: IcArchive,
  หน้าตั้งค่าละเอียด: IbProps,
  ภาพรวม: IcAdjust,
  ขอบและขนาด: IbResample,
  ภาพสลับเส้นและเฟรมเรต: IcInterlace,
  ทำความสะอาดและคมชัด: IcSharp,
  สี: IcPalette,
  ซับและข้อความ: IcSubtitle,
  แผ่นและทีวี: IcDisc,
  กล่องต่อทีวี: IcDevice,
  เครื่องเกม: IcGame,
  มือถือ: IcPhone,
  ไฟล์และการทำงานของโปรแกรม: IbTools,
  คุมคุณภาพและบิตเรต: IcGauge,
  ความเร็วและการปรับแนว: IcFlicker,
  โครงเฟรม: IcFrames,
  กระจายบิต: IcGraph,
  บล็อกและการเคลื่อนไหว: IbTable,
  "มาตรฐาน ป้ายสี และ HDR": IcTag,
  วัดคะแนน: IcCompare,
};
function partIcon(p: GuidePart, book: string) {
  if (p.about) return groupMark(p.about);
  if (book === "presets") return presetMark(p.title, 15);
  const Mark = PART[p.title] ?? (p.title.startsWith("ตัวกรองภาพ") ? IcFilter : IcLayers);
  return <Mark size={15} />;
}

async function read(): Promise<GuideBook[]> {
  const [cards, ...codecs] = await Promise.all([
    gpuParams(),
    ...[...CPU, ...CARDS].map(async ([id, label]) => {
      const data = await encodeFields(id);
      return data && bookOf(data, label);
    }),
  ]);
  return [
    BASICS,
    presetBook(ENCODE_PRESETS),
    FILTERS,
    deviceBook(ENCODE_DEVICES),
    ...codecs.filter((b) => b !== null),
    toolBook(cards),
  ];
}
let kept: Promise<GuideBook[]> | null = null;
/** อ่านข้อมูลทุกตัวเข้ารหัสครั้งเดียวต่อการเปิดโปรแกรม ค้นข้ามเล่มจึงไม่ต้องรอ */
const load = () => (kept ??= read());

/** ชื่อบนกล่อง ⓘ ซ้ำกันได้ จึงหาด้วยรหัสกล่อง */
const keyOf = (i: GuideItem) => (i as Partial<TipItem>).tip ?? i.k;

export default function EncodeGuidePage() {
  const [books, setBooks] = useState<GuideBook[] | null>(null),
    ask = useEncodeAsk();
  useEffect(() => {
    let live = true;
    void load().then((b) => live && setBooks(b));
    return () => {
      live = false;
    };
  }, []);
  return (
    <GuidePage
      id="encode"
      title="คู่มือ encode"
      lead={(n) => `ความหมายและวิธีปรับ ${n.toLocaleString("en-US")} หัวข้อ เป็นข้อมูลชุดเดียวกับหน้าตั้งค่าละเอียด`}
      searchLabel="ค้นในคู่มือ encode"
      books={books}
      shelves={SHELVES}
      icons={ICONS}
      partIcon={partIcon}
      ask={ask}
      keyOf={keyOf}
    >
      <div className="small wk-m no" data-wk-care>
        <IcInfo size={14} />
        <span>
          <Phr>คำแนะนำการปรับมาจากเอกสารของผู้ทำตัวเข้ารหัสและจากที่ลองในเครื่อง ยังไม่ได้เทียบภาพจริงทุกค่า</Phr>
        </span>
      </div>
    </GuidePage>
  );
}
