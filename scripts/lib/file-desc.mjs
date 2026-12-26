// คำอธิบายว่าไฟล์นี้ทำอะไร ใช้กับหน้าผังไฟล์ในหน้าตั้งค่า (BUGS ข้อ 1181 · docs/wiki/ผังไฟล์.md)
// อ่านจากความเห็นหัวไฟล์ แก้หัวไฟล์เมื่อไหร่ผังเปลี่ยนตาม · เทส Rust ที่ไม่มีหัว บอกว่าเทสของไฟล์ไหนจากชื่อ
// ไฟล์ที่เขียนความเห็นไม่ได้ เช่น json กับรูป และชื่อโฟลเดอร์ อยู่ตาราง file-notes.json บรรทัดแรกที่ตรงชนะ
import { createHash } from "crypto";
import { readFileSync } from "fs";

const RAW = readFileSync(new URL("./file-notes.json", import.meta.url), "utf8");
const NOTES = JSON.parse(RAW);
/** เปลี่ยนเมื่อแก้ตารางคำอธิบาย ตัวนับที่จำผลเก่าไว้จะได้อ่านใหม่ */
export const NOTES_ID = createHash("sha1").update(RAW).digest("hex").slice(0, 12);
const FILE_NOTES = NOTES.files.map(([re, text]) => [new RegExp(re), text]);
const THAI = /[ก-๙]/;
/** หัวไฟล์อ่านแค่นี้พอ ความเห็นกลางไฟล์ไม่ใช่คำอธิบายของไฟล์ */
const HEAD_CHARS = 6000;

/** ความเห็นบล็อกแรก หรือบรรทัด // # ที่ติดกันบนสุด */
function headComment(t) {
  // ป้ายของ Rust กับ use strict อยู่ก่อนความเห็นได้
  const s = t.replace(/^(\s*(#!\[.*\]|#!.*|"use strict";))+\s*/, "").trimStart();
  const block = /^(?:\/\*+|<!--|"""|<#)([\s\S]*?)(?:\*\/|-->|"""|#>)/.exec(s);
  if (block) return block[1].split("\n").map((l) => l.replace(/^\s*\* ?/, "").trim());
  const out = [];
  for (const l of s.split("\n")) {
    const m = /^(?:\/\/[/!]?|#)(?!\[)\s?(.*)$/.exec(l.trim());
    if (!m) break;
    out.push(m[1].trim());
  }
  return out;
}

/** ความเห็นไทยบรรทัดแรก ๆ สำหรับไฟล์ที่คำสั่ง import มาก่อนความเห็น */
function firstThaiComment(t) {
  const m = /^\s*(?:\/\*+|\/\/[/!]?)\s*([^\n]*[ก-๙][^\n]*)/m.exec(t);
  return m ? [m[1].replace(/\*\/.*$/, "").trim()] : [];
}

/** ไฟล์เทส Rust ชื่อบอกอยู่แล้วว่าเทสอะไร */
function testOf(p) {
  const s = p.split("/"),
    name = s.pop().replace(/\.rs$/, "");
  if (name.endsWith("_tests")) return `เทสของ ${name.slice(0, -6)}.rs`;
  if (name === "tests") return `เทสของระบบ ${s.pop()}`;
  const at = s.lastIndexOf("tests");
  return at > 0 ? `เทสของระบบ ${s[at - 1]} เรื่อง ${name}` : "";
}

const SPLIT = /(?:แยก|แบ่ง|ย้าย)(?:ออก|มา)*จาก\s*(?:ไฟล์\s*)?([\w./-]+\.[a-z]{2,4})/;

/** [คำอธิบาย, แยกมาจากไฟล์ไหน] · คำอธิบายหลายบรรทัดคั่นด้วย \n บรรทัดแรกคือที่ขึ้นในแถว */
export function describe(p, text) {
  const t = text.slice(0, HEAD_CHARS).replace(/^﻿/, "").replace(/\r\n/g, "\n");
  let lines = [];
  if (p.endsWith(".md")) lines = [/^#+ +(.+)$/m.exec(t)?.[1] ?? ""];
  else if (/\.(html)$/.test(p)) {
    lines = headComment(t.replace(/^\s*<!doctype[^>]*>/i, ""));
    if (!THAI.test(lines[0] ?? "")) lines = [/<title>([^<]+)<\/title>/i.exec(t)?.[1] ?? ""];
  } else if (!/\.(json|svg|txt|tsv|csv|ass|srt)$/.test(p)) lines = headComment(t);
  lines = lines.filter(Boolean);
  if (!lines.some((l) => THAI.test(l)) && /\.(tsx?|mjs|js|rs|css)$/.test(p)) lines = firstThaiComment(t);
  let desc = lines.some((l) => THAI.test(l)) || p.endsWith(".md") ? lines.join("\n") : "";
  if (!desc) desc = FILE_NOTES.find(([re]) => re.test(p))?.[1] ?? "";
  if (!desc && p.endsWith(".rs")) desc = testOf(p);
  return [desc, SPLIT.exec(lines.join(" "))?.[1] ?? ""];
}

/** โฟลเดอร์ไหนเก็บอะไร · descOf คำอธิบายของไฟล์ · ไม่อยู่ในตาราง ใช้หัวของ mod.rs หรือบอกว่าเป็นส่วนย่อยของไฟล์ชื่อเดียวกัน */
export function folderNote(dir, descOf) {
  const note = NOTES.folders[dir] ?? descOf(`${dir}/mod.rs`);
  if (note) return note;
  const day = /^docs\/(report|audit)-(\d{4})-(\d\d)-(\d\d)/.exec(dir);
  if (day) return `ผลกับข้อมูลของรายงานวันที่ ${Number(day[4])}/${Number(day[3])}/${Number(day[2]) + 543}`;
  const whole = [".rs", ".mjs", ".ts", ".tsx"].find((x) => descOf(dir + x) != null);
  return whole ? `ส่วนย่อยของ ${dir.slice(dir.lastIndexOf("/") + 1)}${whole}` : "";
}
