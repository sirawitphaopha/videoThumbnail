// แรมของโปรแกรมย่อยระหว่างแปลง (BUGS ข้อ 1238) · PowerShell ตัวเดียวพิมพ์เรื่อย ๆ เปิดใหม่ทุกครั้งช้าเกินจะเห็นยอด
import { spawn } from "node:child_process";
import { freemem } from "node:os";

const GB = 1024 ** 3,
  round = (v) => Math.round(v * 100) / 100;

/** เฝ้าโปรเซสชื่อนี้ทุกตัวรวมกัน · stop คืนยอดสูงสุดเป็น GB */
export function memory(name) {
  const ask = `while ($true) { $s = (Get-Process ${name} -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum; [Console]::Out.WriteLine([long]$s); Start-Sleep -Milliseconds 150 }`,
    child = spawn("powershell.exe", ["-NoProfile", "-Command", ask], { windowsHide: true });
  let most = 0;
  child.stdout.on("data", (d) => {
    for (const line of String(d).split(/\r?\n/)) most = Math.max(most, Number(line) || 0);
  });
  return {
    stop() {
      child.kill();
      return round(most / GB);
    },
  };
}
/** แรมว่างของเครื่องตอนนี้ */
memory.free = () => round(freemem() / GB);
