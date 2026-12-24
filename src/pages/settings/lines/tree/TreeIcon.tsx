/* ไอคอนของแถวในผังไฟล์ แยกตามนามสกุล วาดด้วย Lucide เหมือนทั้งโปรแกรม (BUGS ข้อ 1181)
   เลือกไอคอนชุดเดิมในหน้าตั้งค่าไว้ ไฟล์ทุกชนิดใช้รูปแผ่นกระดาษกับโฟลเดอร์แบบเดิม */
import {
  Atom,
  Braces,
  CodeXml,
  Cog,
  File,
  FileText,
  Folder,
  FolderOpen,
  Image,
  Palette,
  SquareTerminal,
  type LucideIcon,
} from "lucide-react";
import { Swap } from "../../../../components/icons";
import type { Slot } from "./treeThemes";

const BY_EXT: Record<string, [LucideIcon, Slot]> = {
  tsx: [Atom, "tsx"],
  ts: [Braces, "ts"],
  css: [Palette, "css"],
  rs: [Cog, "rs"],
  mjs: [SquareTerminal, "script"],
  js: [SquareTerminal, "script"],
  sh: [SquareTerminal, "script"],
  ps1: [SquareTerminal, "script"],
  py: [SquareTerminal, "script"],
  html: [CodeXml, "rs"],
  json: [Braces, "data"],
  toml: [Cog, "data"],
  tsv: [FileText, "data"],
  csv: [FileText, "data"],
  md: [FileText, "doc"],
  txt: [FileText, "doc"],
  png: [Image, "img"],
  jpg: [Image, "img"],
  svg: [Image, "img"],
  ico: [Image, "img"],
  icns: [Image, "img"],
};

const extOf = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase();

export function FileIcon({ name, colors }: { name: string; colors: Record<Slot, string> }) {
  const [L, slot] = BY_EXT[extOf(name)] ?? [File, "doc"];
  return (
    <Swap
      L={L}
      c={
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={colors[slot]} strokeWidth="2">
          <path d="M6 3h8l4 4v14H6zM14 3v4h4" />
        </svg>
      }
    />
  );
}

export function DirIcon({ open, solid, color }: { open: boolean; solid: boolean; color: string }) {
  return (
    <Swap
      L={open ? FolderOpen : Folder}
      c={
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill={solid ? color : "none"}
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        >
          <path d="M3 6h6l2 2.5h10V19H3z" />
        </svg>
      }
    />
  );
}
