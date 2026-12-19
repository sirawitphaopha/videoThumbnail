import type { ReactNode } from "react";

/** หนึ่งหัวข้อของหน้าขอบคุณ · แถวละหนึ่งการ์ด */
export type ThanksGroup = {
  title: string;
  note: string;
  files?: string[];
  rows: {
    name: string;
    ver?: string;
    sub?: string;
    what: string;
    tag: string;
    url: string;
    icon: ReactNode;
    file?: string;
  }[];
};
