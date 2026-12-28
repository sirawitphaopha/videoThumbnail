/* กรอบของผังไฟล์ตามธีม แถบหัวกับแถบล่างเลียนแบบหน้าต่างของโปรแกรมต้นทาง (BUGS ข้อ 1181) */
import type { CSSProperties, ReactNode } from "react";
import { treeFont } from "./treeFonts";
import type { Theme } from "./treeThemes";
import Swatch from "../Swatch";

const KEYS = ["Help", "Menu", "View", "Edit", "Copy", "RenMov", "Mkdir", "Delete", "PullDn", "Quit"];

/** สีของแถบหัวเป็นของโปรแกรมต้นทาง ไม่ตามโทน จึงอยู่ในโค้ด */
const LIGHTS = ["#ff5f57", "#febc2e", "#28c840"];
const HEAD: Record<"cmd" | "win" | "xp", CSSProperties> = {
  cmd: { background: "#ffffff", color: "#1a1a1a" },
  win: { background: "linear-gradient(90deg, #000080, #1084d0)", color: "#ffffff", fontWeight: 700 },
  xp: { background: "linear-gradient(#f3f8ff, #c3d9f7)", color: "#15428b", borderBottom: "1px solid #99bbe8" },
};

function Bar({ t }: { t: Theme }) {
  switch (t.bar) {
    case "mac":
    case "finder":
      return (
        <div className={"ft-bar " + t.bar}>
          {LIGHTS.map((c) => (
            <Swatch key={c} color={c} />
          ))}
          <span>Medikammer</span>
        </div>
      );
    case "cmd":
      return (
        <div className="ft-bar" style={HEAD.cmd}>
          C:\WINDOWS\system32\cmd.exe
        </div>
      );
    case "win":
      return (
        <div className="ft-bar" style={HEAD.win}>
          Medikammer
        </div>
      );
    case "xp":
      return (
        <div className="ft-bar" style={HEAD.xp}>
          Folders
        </div>
      );
    case "github":
      return <div className="ft-bar github">Medikammer / main</div>;
    case "explorer":
      return <div className="ft-bar explorer">EXPLORER</div>;
    case "project":
      return <div className="ft-bar project">Project</div>;
    case "commander":
      return <div className="ft-bar commander">D:\MEDIKAMMER</div>;
    default:
      return null;
  }
}

function Foot({ t, name }: { t: Theme; name: string }) {
  if (t.foot === "vim")
    return (
      <div className="ft-foot vim">
        <b>NORMAL</b>
        <span>{name}</span>
      </div>
    );
  if (t.foot === "keys")
    return (
      <div className="ft-foot keys">
        {KEYS.map((k, i) => (
          <span key={k}>
            {i + 1}
            <b>{k}</b>
          </span>
        ))}
      </div>
    );
  return null;
}

/** name ชื่อของแถวที่เลือกอยู่ ขึ้นในแถบล่างแบบ Neovim */
export default function TreeFrame({ t, name, children }: { t: Theme; name: string; children: ReactNode }) {
  const font = treeFont(t.font);
  const v = {
    "--ft-font": font.family,
    "--ft-size": `${font.size}px`,
    "--ft-bg": t.c.bg,
    "--ft-ink": t.c.ink,
    "--ft-dir": t.c.dir,
    "--ft-dim": t.c.dim,
    "--ft-num": t.c.num,
    "--ft-rail": t.c.rail,
    "--ft-cur": t.c.cur,
    "--ft-curink": t.c.curInk,
    "--ft-stripe": t.stripe,
  } as CSSProperties;
  return (
    <div
      className={`ftree${font.flat ? " flat" : ""}${font.bare ? " bare" : ""}${t.sharp ? " sharp" : ""}${t.glow ? " glow" : ""}${t.c.curInk ? " inv" : ""}`}
      style={v}
      data-tree-theme={t.id}
    >
      <Bar t={t} />
      {children}
      <Foot t={t} name={name} />
    </div>
  );
}
