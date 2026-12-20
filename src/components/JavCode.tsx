/* รหัสหนังผู้ใหญ่ สีธีม ฟอนต์ Roboto เหมือนกันทุกจุดในโปรแกรม (BUGS ข้อ 858.1 866) สไตล์ .jcode อยู่ jav-covers.css */
import { codeParts } from "../lib/codeParts";

export default function JavCode({ children }: { children: string }) {
  return <span className="jcode">{children}</span>;
}

/** ข้อความที่อาจมีรหัสหนังปนอยู่ ระบายเฉพาะรหัส */
export function CodeText({ text }: { text: string }) {
  return codeParts(text).map((x, i) => (x.code ? <JavCode key={i}>{x.text}</JavCode> : x.text));
}
