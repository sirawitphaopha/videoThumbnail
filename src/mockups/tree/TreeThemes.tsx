/* หน้าเลือกธีมของผังไฟล์ ครบทุกแบบในหน้าเดียว (BUGS ข้อ 1181) เปิดที่ docs/mockups/file-tree-themes.html
   แถวกับกรอบเป็นตัวจริงที่ลงโปรแกรม ข้อมูลเป็นไฟล์จริงของโปรเจกต์ · กดโฟลเดอร์พับกางได้ กดแถวเพื่อดูแถวที่เลือก */
import { useEffect, useMemo, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import "../../styles/app.css";
import { allDirs, buildTree, flatten, isFresh } from "../../pages/settings/lines/tree/treeCalc";
import { loadTree, type Tree } from "../../pages/settings/lines/tree/treeData";
import { THEMES, type Theme } from "../../pages/settings/lines/tree/treeThemes";
import TreeFrame from "../../pages/settings/lines/tree/TreeFrame";
import TreeRow from "../../pages/settings/lines/tree/TreeRow";

const SHOW = new Set([
  "src/pages/shelf/ShelfGrid.tsx",
  "src/pages/shelf/MovieMenu.tsx",
  "src/lib/liveDom.ts",
  "src/styles/encode/picture.css",
  "src-tauri/src/grab/mod.rs",
  "src-tauri/src/grab/png16.rs",
  "src-tauri/src/subtitle/subshot_fonts.rs",
  "src-tauri/icons/icon.png",
  "scripts/check-stage1.mjs",
  "scripts/line-stats.mjs",
  "docs/ROADMAP.md",
  "CLAUDE.md",
  "index.html",
  "package.json",
]);

function One({ tree, t }: { tree: Tree; t: Theme }) {
  const root = useMemo(
    () => buildTree(tree, { day: tree.days.length - 1, preset: "all", sort: "name", q: "" }),
    [tree],
  );
  const [open, setOpen] = useState(() => new Set(allDirs(root)));
  const [cur, setCur] = useState(4);
  const rows = flatten(root, open);
  const pick = (i: number) => {
    setCur(i);
    const { node } = rows[i];
    if (!node.kids || !node.path) return;
    const next = new Set(open);
    if (!next.delete(node.path)) next.add(node.path);
    setOpen(next);
  };
  return (
    <TreeFrame t={t} name={rows[cur]?.node.name ?? ""}>
      <div style={{ padding: "8px 0" }} role="tree" aria-label={t.name}>
        {rows.map((r, i) => (
          <TreeRow
            key={r.node.path}
            row={r}
            i={i}
            cur={t.id === "app" ? -1 : cur}
            t={t}
            dark={false}
            q=""
            fresh={isFresh(r.node.day, tree.days[tree.days.length - 1])}
            onPick={pick}
          />
        ))}
      </div>
    </TreeFrame>
  );
}

function Page() {
  const [tree, setTree] = useState<Tree | null>(null);
  useEffect(() => {
    void loadTree().then((t) => t && setTree({ ...t, files: t.files.filter((f) => SHOW.has(f.p)) }));
  }, []);
  if (!tree) return <p>ยังไม่มีข้อมูล สั่ง npm run stats:lines ก่อน</p>;
  return (
    <main data-keepcolor>
      {THEMES.map((t, i) => (
        <section key={t.id} data-mock-theme={t.id}>
          <h2>
            {i + 1} {t.name}
          </h2>
          <p>
            {t.group} {t.about}
          </p>
          <One tree={tree} t={t} />
        </section>
      ))}
    </main>
  );
}
// โหมดพัฒนาโหลดไฟล์นี้ซ้ำเมื่อข้อมูลเปลี่ยน ใช้รากเดิม ไม่สร้างซ้อน
const box = document.getElementById("root") as HTMLElement & { tree?: Root };
(box.tree ??= createRoot(box)).render(<Page />);
