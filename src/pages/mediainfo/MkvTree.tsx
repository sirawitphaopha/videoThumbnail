/* โครงสร้างข้างในไฟล์ MKV แบบ mkvinfo (BUGS ข้อ 131 พี่กันสั่ง "เอา เเละอธิบายเพิ่มด้วย" กับ "เอาเข้าคิว")
   ฝั่ง Rust อ่านแบบ EBML เอง (mkvtree.rs) อ่านอย่างเดียว · กดปุ่มแล้วค่อยอ่าน ไม่ให้ดิสก์ทำงานทุกครั้งที่เปิดหน้า
   ต้นไม้กางพับได้ ชั้นที่สำคัญมีปุ่ม ⓘ อธิบายภาษาไทย ชื่อชั้นเป็นคำอังกฤษตามมาตรฐาน Matroska (กฎคำเทคนิคใช้คำอังกฤษ) */
import { Swap } from "../../components/icons";
import { ChevronRight as LuChevronRight } from "lucide-react";
import { useState } from "react";
import { infoApi, type MkvNode } from "../../lib/api/index";
import InfoTip from "../../components/InfoTip";
import { miPeek, miPut } from "./miKeep";
import { CardIcon, Phr, Skel } from "../../components/ui";
import type { Tip } from "../../lib/codecAdv";
import { tip } from "../../lib/tips";

/** คำอธิบายของแต่ละชั้น · ชื่อตรงกับ element() ใน mkvtree.rs */
export const MKV_TIPS: Record<string, Tip> = {
  EBML: tip("MkvTree.MKV_TIPS.EBML"),
  DocType: tip("MkvTree.MKV_TIPS.DocType"),
  DocTypeVersion: tip("MkvTree.MKV_TIPS.DocTypeVersion"),
  Segment: tip("MkvTree.MKV_TIPS.Segment"),
  SeekHead: tip("MkvTree.MKV_TIPS.SeekHead"),
  Seek: tip("MkvTree.MKV_TIPS.Seek"),
  Info: tip("MkvTree.MKV_TIPS.Info"),
  TimestampScale: tip("MkvTree.MKV_TIPS.TimestampScale"),
  Duration: tip("MkvTree.MKV_TIPS.Duration"),
  DateUTC: tip("MkvTree.MKV_TIPS.DateUTC"),
  Title: tip("MkvTree.MKV_TIPS.Title"),
  MuxingApp: tip("MkvTree.MKV_TIPS.MuxingApp"),
  WritingApp: tip("MkvTree.MKV_TIPS.WritingApp"),
  SegmentUUID: tip("MkvTree.MKV_TIPS.SegmentUUID"),
  Tracks: tip("MkvTree.MKV_TIPS.Tracks"),
  TrackEntry: tip("MkvTree.MKV_TIPS.TrackEntry"),
  TrackNumber: tip("MkvTree.MKV_TIPS.TrackNumber"),
  TrackUID: tip("MkvTree.MKV_TIPS.TrackUID"),
  TrackType: tip("MkvTree.MKV_TIPS.TrackType"),
  FlagDefault: tip("MkvTree.MKV_TIPS.FlagDefault"),
  FlagForced: tip("MkvTree.MKV_TIPS.FlagForced"),
  FlagLacing: tip("MkvTree.MKV_TIPS.FlagLacing"),
  FlagEnabled: tip("MkvTree.MKV_TIPS.FlagEnabled"),
  DefaultDuration: tip("MkvTree.MKV_TIPS.DefaultDuration"),
  Name: tip("MkvTree.MKV_TIPS.Name"),
  Language: tip("MkvTree.MKV_TIPS.Language"),
  LanguageBCP47: tip("MkvTree.MKV_TIPS.LanguageBCP47"),
  CodecID: tip("MkvTree.MKV_TIPS.CodecID"),
  CodecPrivate: tip("MkvTree.MKV_TIPS.CodecPrivate"),
  CodecName: tip("MkvTree.MKV_TIPS.CodecName"),
  CodecDelay: tip("MkvTree.MKV_TIPS.CodecDelay"),
  Video: tip("MkvTree.MKV_TIPS.Video"),
  PixelWidth: tip("MkvTree.MKV_TIPS.PixelWidth"),
  PixelHeight: tip("MkvTree.MKV_TIPS.PixelHeight"),
  DisplayWidth: tip("MkvTree.MKV_TIPS.DisplayWidth"),
  DisplayHeight: tip("MkvTree.MKV_TIPS.DisplayHeight"),
  Colour: tip("MkvTree.MKV_TIPS.Colour"),
  Audio: tip("MkvTree.MKV_TIPS.Audio"),
  SamplingFrequency: tip("MkvTree.MKV_TIPS.SamplingFrequency"),
  Channels: tip("MkvTree.MKV_TIPS.Channels"),
  BitDepth: tip("MkvTree.MKV_TIPS.BitDepth"),
  ContentEncodings: tip("MkvTree.MKV_TIPS.ContentEncodings"),
  Chapters: tip("MkvTree.MKV_TIPS.Chapters"),
  EditionEntry: tip("MkvTree.MKV_TIPS.EditionEntry"),
  ChapterAtom: tip("MkvTree.MKV_TIPS.ChapterAtom"),
  ChapterTimeStart: tip("MkvTree.MKV_TIPS.ChapterTimeStart"),
  ChapterTimeEnd: tip("MkvTree.MKV_TIPS.ChapterTimeEnd"),
  ChapterDisplay: tip("MkvTree.MKV_TIPS.ChapterDisplay"),
  ChapString: tip("MkvTree.MKV_TIPS.ChapString"),
  Attachments: tip("MkvTree.MKV_TIPS.Attachments"),
  AttachedFile: tip("MkvTree.MKV_TIPS.AttachedFile"),
  FileName: tip("MkvTree.MKV_TIPS.FileName"),
  FileMediaType: tip("MkvTree.MKV_TIPS.FileMediaType"),
  FileData: tip("MkvTree.MKV_TIPS.FileData"),
  Tags: tip("MkvTree.MKV_TIPS.Tags"),
  Tag: tip("MkvTree.MKV_TIPS.Tag"),
  Targets: tip("MkvTree.MKV_TIPS.Targets"),
  SimpleTag: tip("MkvTree.MKV_TIPS.SimpleTag"),
  TagName: tip("MkvTree.MKV_TIPS.TagName"),
  TagString: tip("MkvTree.MKV_TIPS.TagString"),
  Cues: tip("MkvTree.MKV_TIPS.Cues"),
  CuePoint: tip("MkvTree.MKV_TIPS.CuePoint"),
  CueTime: tip("MkvTree.MKV_TIPS.CueTime"),
  CueClusterPosition: tip("MkvTree.MKV_TIPS.CueClusterPosition"),
  Cluster: tip("MkvTree.MKV_TIPS.Cluster"),
  Timestamp: tip("MkvTree.MKV_TIPS.Timestamp"),
  SimpleBlock: tip("MkvTree.MKV_TIPS.SimpleBlock"),
  BlockGroup: tip("MkvTree.MKV_TIPS.BlockGroup"),
  BlockDuration: tip("MkvTree.MKV_TIPS.BlockDuration"),
  Void: tip("MkvTree.MKV_TIPS.Void"),
  "CRC-32": tip("MkvTree.MKV_TIPS.CRC-32"),
};

/** ชั้นที่กางไว้ตอนเปิด · หัวไฟล์ Segment ข้อมูลเรื่อง และรายการแทร็ก */
const OPEN0 = new Set(["EBML", "Segment", "Info", "Tracks"]);

function Row({
  n,
  depth,
  path,
  open,
  toggle,
}: {
  n: MkvNode;
  depth: number;
  path: string;
  open: Set<string>;
  toggle: (p: string) => void;
}) {
  const has = n.kids.length > 0;
  const on = open.has(path);
  const tip = MKV_TIPS[n.name];
  return (
    <>
      <div className="mkt-row" style={{ paddingLeft: 8 + depth * 18 }} data-mkt={n.name} data-mkt-path={path}>
        {has ? (
          <button
            type="button"
            className={"mkt-car" + (on ? " on" : "")}
            aria-expanded={on}
            aria-label={`${on ? "พับ" : "กาง"} ${n.name}`}
            onClick={() => toggle(path)}
            data-mkt-toggle={path}
          >
            <Swap
              L={LuChevronRight}
              c={
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
              }
            />
          </button>
        ) : (
          <span className="mkt-car none" />
        )}
        <b className="mkt-name">{n.name}</b>
        {tip && <InfoTip title={n.name} tip={tip} noAbbr />}
        {n.value != null && (
          <span className="mkt-val" data-mkt-val>
            {n.value}
          </span>
        )}
        {n.id && (
          <span className="small mkt-pos">{`ไบต์ที่ ${n.pos.toLocaleString("en-US")}${n.size != null ? ` ขนาด ${n.size.toLocaleString("en-US")}` : " ไม่รู้ขนาด"}`}</span>
        )}
      </div>
      {has &&
        on &&
        n.kids.map((k, i) => <Row key={i} n={k} depth={depth + 1} path={`${path}/${i}`} open={open} toggle={toggle} />)}
    </>
  );
}

export default function MkvTree({ path }: { path: string }) {
  // โครงสร้างที่อ่านแล้วกับหมวดที่กางไว้ จำต่อไฟล์ กลับมาไฟล์เดิมไม่ต้องกดอ่านใหม่ (BUGS ข้อ 359.5 miKeep.ts) · หน้าข้อมูลไฟล์เช็กเวลาแก้ไฟล์ให้ ไฟล์ถูกแก้การ์ดนี้ถูกสร้างใหม่จากชุดว่าง
  const kept = miPeek(path);
  const [st, setSt] = useState<{ s: "idle" | "busy" | "done" | "fail"; root?: MkvNode; err?: string }>(() =>
    kept?.tree ? { s: "done", root: kept.tree } : { s: "idle" },
  );
  const [open, setOpenS] = useState<Set<string>>(() => new Set(kept?.open ?? []));
  const setOpen = (f: Set<string> | ((o: Set<string>) => Set<string>)) =>
    setOpenS((o) => {
      const n = typeof f === "function" ? f(o) : f;
      miPut(path, { open: [...n] });
      return n;
    });
  const load = () => {
    setSt({ s: "busy" });
    infoApi.mkvTree(path).then(
      (root) => {
        const o = new Set<string>(["r"]);
        const walk = (n: MkvNode, p: string) =>
          n.kids.forEach((k, i) => {
            if (OPEN0.has(k.name)) {
              o.add(`${p}/${i}`);
              walk(k, `${p}/${i}`);
            }
          });
        walk(root, "r");
        miPut(path, { tree: root });
        setOpen(o);
        setSt({ s: "done", root });
      },
      (e) => setSt({ s: "fail", err: String(e) }),
    );
  };
  const toggle = (p: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });
  const all = (on: boolean) => {
    if (!st.root) return;
    const o = new Set<string>(["r"]);
    if (on) {
      const walk = (n: MkvNode, p: string) =>
        n.kids.forEach((k, i) => {
          if (k.kids.length) {
            o.add(`${p}/${i}`);
            walk(k, `${p}/${i}`);
          }
        });
      walk(st.root, "r");
    }
    setOpen(o);
  };
  return (
    <div className="card" data-mkvtree>
      <h3 style={{ justifyContent: "space-between" }}>
        <span>
          โครงสร้างไฟล์ MKV <InfoTip title="โครงสร้างไฟล์ MKV" tip={TREE_TIP} noAbbr />
        </span>
        {st.s === "done" && (
          <span className="minirow" style={{ margin: 0 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => all(true)} data-mkt-all>
              กางทั้งหมด
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => all(false)} data-mkt-none>
              พับทั้งหมด
            </button>
          </span>
        )}
      </h3>
      {st.s === "idle" && (
        <div className="minirow" style={{ marginTop: 0, alignItems: "center" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={load} data-mkvtree-load>
            อ่านโครงสร้าง
          </button>
          <span className="small">
            <Phr>ดูชั้นข้อมูลข้างในไฟล์แบบโปรแกรม mkvinfo ทั้งหัวไฟล์ แทร็ก Chapter แท็ก และสารบัญกระโดด โปรแกรมอ่านอย่างเดียว</Phr>
          </span>
        </div>
      )}
      {st.s === "busy" && (
        <div aria-busy="true" data-mkvtree-busy>
          {Array.from({ length: 8 }, (_, i) => (
            <Skel key={i} w={`${30 + ((i * 29) % 45)}%`} h={12} style={{ margin: "8px 0", marginLeft: (i % 3) * 18 }} />
          ))}
        </div>
      )}
      {st.s === "fail" && (
        <div className="stat bad" data-mkvtree-err>
          <CardIcon kind="bad" />
          <div>
            <b>อ่านโครงสร้างไม่ได้</b>
            <Phr>{st.err ?? ""}</Phr>
          </div>
        </div>
      )}
      {st.s === "done" && st.root && (
        <div className="mkt" data-mkvtree-root>
          {st.root.kids.map((k, i) => (
            <Row key={i} n={k} depth={0} path={`r/${i}`} open={open} toggle={toggle} />
          ))}
        </div>
      )}
    </div>
  );
}

const TREE_TIP: Tip = tip("MkvTree.TREE_TIP");
