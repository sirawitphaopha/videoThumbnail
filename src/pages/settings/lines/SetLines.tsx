/* หัวข้อบรรทัดโค้ดในหน้าตั้งค่า ไว้ดูเล่นว่าแต่ละรุ่นโค้ดโตขึ้นเท่าไหร่ (BUGS ข้อ 160 · docs/PLAN-2026-11-27-นับบรรทัด.md)
   มีหลายหน้าสลับกันด้วยปุ่มข้างชื่อหัวข้อ หน้าบรรทัด LinesView หน้าไฟล์ files/FilesView (BUGS ข้อ 1178 · docs/wiki/หน้านับจำนวนไฟล์.md)
   และหน้าผังไฟล์ tree/TreeView (BUGS ข้อ 1181 · docs/wiki/ผังไฟล์.md)
   ไฟล์นี้มีแค่แถบหัว ปุ่มสลับ และข้อความตอนยังไม่มีตัวเลข */
import { useState, type ReactNode } from "react";
import { FolderTree } from "lucide-react";
import InfoTip from "../../../components/InfoTip";
import { IcFile, IcLines, Swap } from "../../../components/icons";
import { Seg } from "../../../components/ui";
import { usePageActive } from "../../../lib/pageActive";
import SecCard from "../SecCard";
import type { SetOpen } from "../setCtx";
import FmtDialog from "./FmtDialog";
import LinesView from "./LinesView";
import FilesView from "./files/FilesView";
import { fmtDone } from "./fmtData";
import { STATS } from "./lineData";
import { FILES_TIP, LINES_TIP, TREE_TIP } from "./lineTips";
import TreeView from "./tree/TreeView";

type Side = "lines" | "files" | "tree";
const KEY = "lines-side";
const HEAD = {
  lines: {
    tip: LINES_TIP,
    title: "บรรทัดโค้ดนับอะไรบ้าง",
    desc: "ทุกบรรทัดของโปรเจกต์ ย้อนไปถึงวันแรกที่เริ่มเขียน",
  },
  files: {
    tip: FILES_TIP,
    title: "จำนวนไฟล์นับอะไรบ้าง",
    desc: "ทุกไฟล์ของโปรเจกต์ ย้อนไปถึงวันแรกที่เริ่มเขียน",
  },
  tree: {
    tip: TREE_TIP,
    title: "ผังไฟล์บอกอะไรบ้าง",
    desc: "ต้นไม้ของทุกไฟล์ บอกว่าทำอะไรและสร้างวันไหน",
  },
} as const;

function loadSide(): Side {
  try {
    const s = localStorage.getItem(KEY);
    return s === "files" || s === "tree" ? s : "lines";
  } catch {
    return "lines";
  }
}

const IcTree = () => (
  <Swap
    L={FolderTree}
    c={
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path d="M5 3v15h6M5 8h6M13 5h7v6h-7zM13 15h7v6h-7z" />
      </svg>
    }
  />
);
const withIcon = (icon: ReactNode, name: string) => (
  <span className="lst-ic">
    {icon}
    {name}
  </span>
);

export default function SetLines({ pg }: { pg: SetOpen }) {
  const { sec } = pg;
  // หน้าตั้งค่าเปิดอยู่บนจอไหม ไปหน้าอื่นแล้วกลับมา ตัวเลขการ์ดวิ่งใหม่ (BUGS ข้อ 227.3)
  const on = usePageActive() && sec === "lines";
  const st = STATS?.ok && STATS.points.length ? STATS : null;
  const [side, setSide] = useState<Side>(loadSide);
  const pickSide = (s: Side) => {
    setSide(s);
    try {
      localStorage.setItem(KEY, s);
    } catch {
      /* จำไม่ได้ เปิดครั้งหน้าเริ่มที่หน้าบรรทัด */
    }
  };
  // แดชบอร์ดไฟล์ที่จัดบรรทัดแล้ว (BUGS ข้อ 697)
  const [fmtOpen, setFmtOpen] = useState(false);
  const h = HEAD[side];
  // data-keepcolor ตัวแปลงโทนไม่เปลี่ยนสีกลุ่มที่เขียนในโค้ด (สีเป็นเนื้อหาของกราฟ มีชุดของพื้นมืดเอง) ส่วนพื้นกับปุ่มยังตามโทนผ่านตัวแปร
  return (
    <SecCard id="lines" sec={sec} data-keepcolor>
      {/* คำอธิบายต่อท้ายหัวข้อในแถบเดียวกัน (BUGS ข้อ 219) */}
      <h3 className="lst-hbar">
        <span className="lst-hname">
          บรรทัดโค้ด <InfoTip key={side} title={h.title} tip={h.tip} />
        </span>
        <span className="lst-sides" data-lines-side={side}>
          <Seg<Side>
            label="นับบรรทัด นับไฟล์ หรือดูผังไฟล์"
            small
            value={side}
            onChange={pickSide}
            options={[
              { value: "lines", label: withIcon(<IcLines size={13} />, "บรรทัด") },
              { value: "files", label: withIcon(<IcFile size={13} />, "ไฟล์") },
              { value: "tree", label: withIcon(<IcTree />, "ผังไฟล์") },
            ]}
          />
        </span>
        <span className="small lst-hdesc" data-lines-desc>
          {h.desc}
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm lst-fmtbtn"
          onClick={() => setFmtOpen(true)}
          title="ดูว่าไฟล์ไหนจัดบรรทัดแล้ว ทั้งฝั่ง Rust หน้าจอ และสคริปต์"
          data-fmt-open
        >
          <IcLines size={14} />
          ไฟล์ที่จัดบรรทัดแล้ว ({fmtDone.toLocaleString("en-US")})
        </button>
      </h3>
      <FmtDialog open={fmtOpen} onClose={() => setFmtOpen(false)} />
      {!st ? (
        <div className="lst-empty" data-lines-empty>
          <b>ยังไม่มีตัวเลข</b>
          <div className="small">
            {STATS?.why
              ? `นับไม่สำเร็จเพราะ${STATS.why}`
              : "ตัวนับยังไม่ได้รัน ซึ่งจะรันเองตอนเปิดโหมดพัฒนาหรือสร้างโปรแกรม หรือสั่ง npm run stats:lines เอง"}
          </div>
        </div>
      ) : side === "tree" ? (
        <TreeView />
      ) : side === "files" ? (
        <FilesView st={st} on={on} />
      ) : (
        <LinesView st={st} on={on} />
      )}
    </SecCard>
  );
}
