/* ทางคุยของฉากที่จำไว้กับภาพเคลื่อนไหว (src-tauri/src/scene) · แผน docs/PLAN-2026-12-23-ระบบ-encode.md */

/** ค่าตั้งของภาพเคลื่อนไหว ช่อง anim ใน settings.json · dir ว่างคือที่เดียวกับภาพเฟรม */
export type AnimSet = { dir: string };
export const ANIM_SET_DEFAULT: AnimSet = { dir: "" };
