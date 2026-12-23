/* หัวข้อปรับภาพในแผงขวา บอกว่าปรับอะไรไว้ กับสิ่งที่โปรแกรมเจอในไฟล์พร้อมปุ่มกดใช้ (BUGS ข้อ 1074 · รายงานข้อ 18.2.4)
   โปรแกรมหาให้แล้วบอก ไม่แก้ภาพเอง · เลือกหลายเรื่องหรือทั้งคิว ขอบใช้ค่าของแต่ละเรื่อง */
import { IbCrop, IbSwap, IbTick, IbUndo } from "../../components/icons";
import { IcAdjust, IcFilmRoll, IcFound, IcInterlace, IcSun } from "../../components/icons/encode";
import { Phr } from "../../components/ui";
import type { EncodeItem } from "../../lib/api";
import { hdrText } from "../../lib/encode/describe";
import { adjusted, barsOf, draftOf, edgesOf, edgesText, scanFix } from "../../lib/encode/filters";
import { FILTERS_OFF, filtersOf } from "../../lib/encode/filtersOff";
import { originOf } from "../../lib/encode/presets";
import { tip } from "../../lib/tips";
import Sec from "./Sec";
import type { EncodePg } from "./useEncodePage";

export default function PictureSec({ pg }: { pg: EncodePg }) {
  const { target, setDlg } = pg,
    { items, chosen } = target,
    one = items.length === 1 ? items[0]! : null,
    toSdr = chosen.spec.video.hdr === "sdr" && items.some((x) => x.source?.video.hdr),
    done = [...adjusted(draftOf(chosen.spec.picture, one?.job)), ...(toSdr ? ["แปลง HDR เป็นภาพธรรมดา"] : [])],
    text = done.length ? done.join(", ") : "ยังไม่ได้ปรับ ภาพเท่าต้นฉบับ";
  return (
    <Sec
      icon={<IcAdjust size={15} />}
      title="ปรับภาพ"
      tip={tip("encode.pic.window")}
      right={
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="ตัดขอบ ย่อ แก้ภาพสลับเส้น ลดนอยส์ ปรับสี ฝังซับ เห็นภาพก่อนกับหลังทันที"
          onClick={() => setDlg({ kind: "picture" })}
          data-enc-picture
        >
          <IcAdjust size={14} />
          เปิดหน้าต่างปรับภาพ
        </button>
      }
    >
      <p className={"enc-picsum" + (done.length ? " on" : "")} data-elip title={text} data-enc-picsum>
        {text}
      </p>
      <Bars pg={pg} one={one} />
      <Scan pg={pg} one={one} />
      <Hdr pg={pg} />
      {one && one.source && !one.bad && one.look === null && one.state === "wait" && (
        <p className="enc-found waiting" data-enc-looking>
          <IcFound size={15} />
          <span>ยังไม่ได้หาขอบดำกับภาพสลับเส้น คิวหาให้ทีละเรื่อง</span>
        </p>
      )}
    </Sec>
  );
}

type RowProps = {
  kind: "crop" | "scan" | "hdr";
  icon: React.ReactNode;
  text: string;
  note?: string | false;
  used: boolean;
  /** ปุ่มกดใช้ */
  fix: { icon: React.ReactNode; label: string; title?: string; go: () => void };
  undo: () => void;
};
function Row({ kind, icon, text, note, used, fix, undo }: RowProps) {
  return (
    <div className={"enc-found" + (used ? " used" : "")} data-enc-found={kind} data-used={used ? "" : undefined}>
      {icon}
      <span>
        <Phr>{text}</Phr>
        {note && (
          <small>
            <Phr>{note}</Phr>
          </small>
        )}
      </span>
      {used ? (
        <button type="button" className="enc-link" onClick={undo} data-enc-unfix={kind}>
          <IbUndo size={13} />
          เลิกใช้
        </button>
      ) : (
        <button type="button" className="btn btn-ghost btn-sm" title={fix.title} onClick={fix.go} data-enc-fix={kind}>
          {fix.icon}
          {fix.label}
        </button>
      )}
    </div>
  );
}
type Part = { pg: EncodePg; one: EncodeItem | null };
const howMany = (n: number, all: number) => (n === all ? `ทั้ง ${n} เรื่อง` : `${n} จาก ${all} เรื่อง`);

function Bars({ pg, one }: Part) {
  const { items } = pg.target,
    found = items.flatMap((it) => {
      const bars = barsOf(it.look);
      return bars ? [{ it, bars }] : [];
    });
  if (!found.length) return null;
  const used = found.every(({ it }) => it.job.crop),
    unsure = found.filter(({ bars }) => !bars.sure).length,
    edges = one && edgesText(one.job.crop ?? found[0]!.bars);
  return (
    <Row
      kind="crop"
      icon={<IbCrop size={15} />}
      text={
        one
          ? `${used ? "ตัดขอบ" : "เจอขอบดำ"} ${edges}`
          : `${used ? "ตัดขอบดำแล้ว" : "เจอขอบดำ"} ${howMany(found.length, items.length)}`
      }
      note={!used && unsure > 0 && (one ? "บางช่วงขอบไม่เท่ากัน ค่านี้คือขอบที่แคบที่สุด" : `มี ${unsure} เรื่องที่บางช่วงขอบไม่เท่ากัน`)}
      used={used}
      fix={{
        icon: <IbTick size={14} />,
        label: one ? "ตัดตามนี้" : "ตัดทุกเรื่อง",
        title: one ? undefined : "แต่ละเรื่องใช้ขอบของตัวเอง เรื่องที่ตัดไว้แล้วไม่เปลี่ยน",
        go: () => {
          for (const { it, bars } of found) if (!it.job.crop) pg.setOwn(it, { crop: edgesOf(bars) });
        },
      }}
      undo={() => {
        for (const { it } of found) pg.setOwn(it, { crop: null });
      }}
    />
  );
}

function Scan({ pg, one }: Part) {
  const { target, mine } = pg,
    anime = originOf(target.chosen, mine)?.group === "Anime",
    found = target.items.flatMap((it) => {
      const fix = scanFix(it.look, anime);
      return fix ? [{ it, fix }] : [];
    });
  if (!found.length) return null;
  const scanOf = (it: EncodeItem) => filtersOf(it.job.spec.picture).scan,
    used = found.every(({ it }) => scanOf(it)),
    first = found[0]!,
    film = found.every(({ it }) => it.look?.scan.kind === "telecine");
  const go = () => {
    // วิธีเดียวกันส่งครั้งเดียว ทุกเรื่องในกลุ่มนี้ใช้ค่าชุดเดียวกันอยู่แล้ว
    const groups = new Map<string, typeof found>();
    for (const x of found) {
      if (scanOf(x.it)) continue;
      const key = x.fix.scan + x.fix.onlyMarked;
      groups.set(key, [...(groups.get(key) ?? []), x]);
    }
    for (const list of groups.values()) {
      const { scan, onlyMarked } = list[0]!.fix;
      pg.setSome(
        list.map((x) => x.it),
        (s) => ({
          ...s,
          picture: { ...s.picture, filters: { ...filtersOf(s.picture), scan, onlyMarked } },
        }),
      );
    }
  };
  const { scan, deint, double, onlyMarked } = FILTERS_OFF;
  return (
    <Row
      kind="scan"
      icon={film ? <IcFilmRoll size={15} /> : <IcInterlace size={15} />}
      text={
        one
          ? (one.look?.scan.text ?? "")
          : `${film ? "ฟิล์มที่แปลงเป็นทีวี" : "ภาพสลับเส้นหรือฟิล์ม"} ${howMany(found.length, target.items.length)}`
      }
      note={used && (one ? `${first.fix.label}แล้ว` : "แก้แล้วทุกเรื่อง")}
      used={used}
      fix={{
        icon: <IbTick size={14} />,
        label: one ? first.fix.label : "แก้ทุกเรื่อง",
        title: one ? undefined : "แต่ละเรื่องใช้วิธีที่ตรงกับภาพของเรื่องนั้น",
        go,
      }}
      undo={() =>
        pg.setSome(
          found.map((x) => x.it),
          (s) => ({
            ...s,
            picture: { ...s.picture, filters: { ...filtersOf(s.picture), scan, deint, double, onlyMarked } },
          }),
        )
      }
    />
  );
}

function Hdr({ pg }: { pg: EncodePg }) {
  const { items, chosen } = pg.target,
    found = items.filter((x) => x.source?.video.hdr);
  if (!found.length) return null;
  const used = chosen.spec.video.hdr === "sdr",
    kinds = [...new Set(found.map((x) => hdrText(x.source!.video.hdr)))].join(" "),
    set = (hdr: "keep" | "sdr") => pg.setSpec((s) => ({ ...s, video: { ...s.video, hdr } }));
  return (
    <Row
      kind="hdr"
      icon={<IcSun size={15} />}
      text={
        items.length === 1
          ? `ต้นฉบับเป็น ${kinds} ${used ? "แปลงเป็นภาพธรรมดา" : "คงสีเดิม"}`
          : `ต้นฉบับเป็น ${kinds} ${howMany(found.length, items.length)}`
      }
      used={used}
      fix={{ icon: <IbSwap size={13} />, label: "แปลงเป็นภาพธรรมดา", go: () => set("sdr") }}
      undo={() => set("keep")}
    />
  );
}
