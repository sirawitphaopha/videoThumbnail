/* หน้าผังไฟล์ของหัวข้อบรรทัดโค้ด ต้นไม้ของทุกไฟล์ บอกว่าไฟล์นั้นทำอะไร เกิดวันไหน ยาวกี่บรรทัด (BUGS ข้อ 1181 · docs/wiki/ผังไฟล์.md)
   บนลงล่าง แถวปุ่ม TreeBar แถบเวลา TreeTime แล้วเป็นผังหนึ่งหรือสองฝั่ง TreePane กดไฟล์เปิดกล่องรายละเอียด card/FileCard ไฟล์ที่ไม่มีแล้วเปิด GoneInfo
   สร้างต้นไม้อยู่ treeCalc ธีมอยู่ treeThemes ข้อมูลอยู่ treeData ค่าที่จำอยู่ useTreeState */
import { useEffect, useMemo, useState } from "react";
import { Skel } from "../../../../components/ui";
import { searchByName } from "../../../../lib/thaiSearch";
import { useCards } from "../card/cardData";
import FileCard, { CardWait } from "../card/FileCard";
import { darkBg } from "../lineData";
import GoneInfo from "./GoneInfo";
import TreeBar from "./TreeBar";
import TreePane from "./TreePane";
import TreeTime from "./TreeTime";
import { buildTree } from "./treeCalc";
import { loadTree, type Tree, type TreeFile } from "./treeData";
import { themeOf } from "./treeThemes";
import { useTreeState } from "./useTreeState";

/** ทุกโฟลเดอร์ที่ครอบไฟล์นี้ */
const above = (path: string) => {
  const s = path.split("/");
  return s.slice(1).map((_, i) => s.slice(0, i + 1).join("/"));
};

function Loaded({ tree }: { tree: Tree }) {
  const st = useTreeState(),
    { s } = st;
  const [typed, setTyped] = useState("");
  const [day, setDay] = useState(tree.days.length - 1);
  const [file, setFile] = useState<TreeFile | null>(null);
  const [jump, setJump] = useState<{ path: string; n: number } | null>(null);
  const end = tree.days.length - 1,
    at = Math.min(day, end);
  const found = useMemo(() => searchByName(tree.files, typed, (f) => `${f.p} ${f.short}`), [tree, typed]);
  const q = found.swapped ? found.used : typed.trim();
  const root = useMemo(
    () => buildTree(tree, { day: at, preset: s.preset, sort: s.sort, q }),
    [tree, at, s.preset, s.sort, q],
  );
  const born = useMemo(() => tree.files.filter((f) => f.run[0] === at).length, [tree, at]);
  const cards = useCards(tree),
    path = file && !file.gone ? file.p : null;
  const t = themeOf(s.theme),
    dark = darkBg(),
    pair = s.look === "pair";
  /** ในกล่องกดไปดูไฟล์อื่นได้ ปิดแล้วผังไปอยู่ที่ไฟล์สุดท้ายที่ดู */
  const close = (last?: string) => {
    setFile(null);
    if (!last || last === path) return;
    setTyped("");
    setDay(end);
    st.setOpen("a", [...new Set([...s.open.a, ...above(last)])]);
    setJump((j) => ({ path: last, n: (j?.n ?? 0) + 1 }));
  };
  return (
    <div className="tree" data-tree-view={s.look}>
      <div className="tree-head" data-tree-head>
        <TreeBar st={st} q={typed} onQ={setTyped} swap={found.swapped ? found.used : ""} />
        <TreeTime days={tree.days} day={at} onDay={setDay} files={root.files} lines={root.lines} born={born} />
      </div>
      <div className={"tree-panes" + (pair ? " both" : "")}>
        {(["a", "b"] as const).slice(0, pair ? 2 : 1).map((side) => (
          <TreePane
            key={side}
            side={side}
            root={root}
            t={t}
            dark={dark}
            q={q}
            today={tree.days[at]}
            open={s.open[side]}
            onOpen={(list) => st.setOpen(side, list)}
            onFile={setFile}
            jump={side === "a" ? jump : null}
          />
        ))}
      </div>
      {file?.gone && <GoneInfo f={file} dark={dark} onClose={close} />}
      {typeof cards === "string" || !cards ? (
        path && <CardWait none={cards === "none"} onClose={close} />
      ) : (
        <FileCard all={cards} path={path} onClose={close} />
      )}
    </div>
  );
}

export default function TreeView() {
  const [tree, setTree] = useState<Tree | null | "none">(null);
  useEffect(() => {
    let live = true;
    loadTree()
      .then((t) => live && setTree(t ?? "none"))
      .catch(() => live && setTree("none"));
    return () => {
      live = false;
    };
  }, []);
  if (tree === "none")
    return (
      <div className="lst-empty" data-tree-none>
        <b>ยังไม่มีข้อมูลผังไฟล์</b>
        <div className="small">เปิดโหมดพัฒนาหรือสั่ง npm run stats:lines แล้วตัวนับจะเก็บให้</div>
      </div>
    );
  if (!tree)
    return (
      <div className="tree-wait" aria-label="กำลังเปิดผังไฟล์">
        {Array.from({ length: 14 }, (_, i) => (
          <Skel key={i} w={`${34 + ((i * 17) % 46)}%`} h={14} style={{ marginLeft: (i % 4) * 18 }} />
        ))}
      </div>
    );
  return <Loaded tree={tree} />;
}
