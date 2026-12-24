/* หน้าขอบคุณ ที่มาของธีมในหน้าผังไฟล์ (BUGS ข้อ 1181 พี่กันสั่ง 25 ธ.ค. 2569 "อย่าลืมใส่หน้าขอบคุณเรื่องเราเอาธีมสีผังไฟล์มา")
   สีของแต่ละธีมอยู่ settings/lines/tree/treeThemes.ts · ลิงก์ที่กดเปิดได้อยู่ thank_links.rs ฝั่ง Rust · README รายการขอบคุณแถวเดียวกัน */
import { IcExtract, IcFile, IcLines, IcPalette } from "../../../components/icons";
import type { ThanksGroup } from "./types";

export const THEMES: ThanksGroup[] = [
  {
    title: "ธีมสีของผังไฟล์",
    note: "ใช้ชุดสีกับหน้าตาเป็นแบบในหน้าผังไฟล์ หัวข้อบรรทัดโค้ด แล้วเขียนเอง ไม่ได้ใช้โค้ดของโปรแกรมเหล่านี้",
    rows: [
      {
        icon: <IcFile />,
        name: "GitHub Primer",
        what: "ธีม GitHub เข้ม\nกับธีม Markdown ขาวและเข้ม",
        tag: "ชุดสี, MIT",
        url: "github.com/primer/primitives",
      },
      {
        icon: <IcLines />,
        name: "Neovim กับ nvim-tree",
        what: "หน้าตาของธีม Neovim สองแบบ\nกับธีม nvim-tree ดำ",
        tag: "ไอเดีย, Apache 2.0, GPLv3",
        url: "neovim.io, github.com/nvim-tree/nvim-tree.lua",
      },
      {
        icon: <IcPalette />,
        name: "Tokyo Night",
        what: "ชุดสีของธีม Neovim น้ำเงิน",
        tag: "ชุดสี, Apache 2.0",
        url: "github.com/folke/tokyonight.nvim",
      },
      {
        icon: <IcFile />,
        name: "VS Code",
        what: "ธีม VS Code แบบแผง Explorer",
        tag: "ชุดสี, MIT",
        url: "github.com/microsoft/vscode",
      },
      {
        icon: <IcFile />,
        name: "IntelliJ IDEA ของ JetBrains",
        what: "ธีม JetBrains Darcula แบบแผง Project",
        tag: "ชุดสี",
        url: "github.com/JetBrains/intellij-community",
      },
      {
        icon: <IcPalette />,
        name: "Monokai",
        what: "ชุดสีของธีม Sublime Monokai\nออกแบบโดย Wimer Hazenberg",
        tag: "ชุดสี",
        url: "monokai.pro",
      },
      {
        icon: <IcPalette />,
        name: "Dracula",
        what: "ชุดสีของธีม Dracula",
        tag: "ชุดสี, MIT",
        url: "draculatheme.com",
      },
      {
        icon: <IcPalette />,
        name: "Nord",
        what: "ชุดสีของธีม Nord",
        tag: "ชุดสี, MIT",
        url: "nordtheme.com",
      },
      {
        icon: <IcPalette />,
        name: "Catppuccin",
        what: "ชุดสีของธีม Catppuccin แบบ Mocha",
        tag: "ชุดสี, MIT",
        url: "catppuccin.com",
      },
      {
        icon: <IcPalette />,
        name: "Gruvbox",
        what: "ชุดสีของธีม Gruvbox",
        tag: "ชุดสี, MIT",
        url: "github.com/morhetz/gruvbox",
      },
      {
        icon: <IcPalette />,
        name: "Solarized",
        what: "ชุดสีของธีม Solarized ขาว",
        tag: "ชุดสี, MIT",
        url: "ethanschoonover.com/solarized",
      },
      {
        icon: <IcExtract />,
        name: "Norton Commander, Windows และ Finder",
        what: "หน้าตาของธีมหน้าต่างไฟล์และธีมเรโทร",
        tag: "ไอเดีย",
        url: "en.wikipedia.org/wiki/Norton_Commander",
      },
    ],
  },
];
