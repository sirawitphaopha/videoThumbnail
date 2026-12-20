/* การ์ดของตัวแปลงที่ไม่เสียคุณภาพ FLAC ALAC WavPack Monkey's Audio TAK (แบ่งจาก lib/codecAdv.ts) */
import { tip } from "../tips";
import { BITS, RATE, VERIFY } from "./cards";
import { type CodecCards, ints, num } from "./core";
import { FLAC_P, alacSize, apeSize, raw, takSize, wvSize } from "./size";

export const FLAC: CodecCards = {
  tip: tip("codecAdv.flac"),
  cards: [
    {
      key: "level",
      label: "Compression level",
      kind: "step",
      def: 5,
      stops: ints(0, 8),
      note: "ระดับการบีบ 0 เร็วที่สุด 8 ไฟล์เล็กที่สุด และเสียงเหมือนต้นฉบับทุกระดับ",
      tip: tip("codecAdv.flac.level"),
      size: (v, x) => (raw(x) * FLAC_P[num(v.level, 5)]) / 100,
    },
    {
      key: "threads",
      label: "Threads",
      kind: "step",
      def: 4,
      stops: ints(1, 16),
      major: [1, 2, 4, 6, 8, 10, 12, 14, 16],
      eng: ["native"],
      note: "ใหม่ใน 1.5.0 แปลงหลายเส้นพร้อมกัน เร็วขึ้นมาก",
      tip: tip("codecAdv.flac.threads"),
    },
    VERIFY("On"),
    BITS,
    RATE,
    {
      key: "block",
      label: "Block size",
      kind: "dd",
      def: "Auto",
      opts: [
        ["Auto", "Auto (4,096)"],
        ["1152", "1,152"],
        ["2304", "2,304"],
        ["4096", "4,096"],
        ["4608", "4,608"],
      ],
      note: "ผู้ทำแนะนำให้ปล่อย Auto",
      tip: tip("codecAdv.flac.block"),
      size: "แทบไม่เปลี่ยน",
    },
  ],
};

export const ALAC: CodecCards = {
  tip: tip("codecAdv.alac"),
  cards: [
    {
      key: "speed",
      label: "Speed",
      kind: "seg",
      def: "Normal",
      opts: ["Normal", "Fast"],
      note: "Fast แปลงเร็วขึ้นแต่ไฟล์ใหญ่ขึ้นชัดเจน ส่วนเสียงเหมือนต้นฉบับทั้งสองแบบ",
      tip: tip("codecAdv.alac.speed"),
      size: alacSize,
    },
    BITS,
    RATE,
  ],
};

export const WV: CodecCards = {
  tip: tip("codecAdv.wv"),
  cards: [
    {
      key: "mode",
      label: "Mode",
      kind: "seg",
      def: "Normal",
      opts: ["Fast", "Normal", "High", "Very High"],
      note: "High เล็กลงแต่ถอดช้าลงเล็กน้อย",
      tip: tip("codecAdv.wv.mode"),
      size: wvSize,
    },
    {
      key: "extra",
      label: "Extra",
      kind: "step",
      def: 0,
      stops: ints(0, 6),
      eng: ["native"],
      note: "บีบเพิ่มได้ 0–6 ใช้เวลาแปลงมากขึ้น แต่ตอนเล่นถอดเร็วเท่าเดิม",
      tip: tip("codecAdv.wv.extra"),
      size: wvSize,
    },
    VERIFY("Off"),
    BITS,
    RATE,
  ],
};

export const APE: CodecCards = {
  tip: tip("codecAdv.ape"),
  cards: [
    {
      key: "level",
      label: "Compression level",
      kind: "seg",
      def: "Normal",
      opts: ["Fast", "Normal", "High", "Extra High", "Insane"],
      note: "ระดับการบีบ เสียงเหมือนต้นฉบับทุกระดับ ไม่มีช่อง Verify เพราะตัวบีบทำงานผ่าน DLL และไม่ถอดกลับมาเทียบ โปรแกรมจึงตรวจชนิดและความยาวของไฟล์ใหม่ให้แทน",
      tip: tip("codecAdv.ape.level"),
      size: apeSize,
    },
    BITS,
    RATE,
  ],
};

export const TAK: CodecCards = {
  tip: tip("codecAdv.tak"),
  cards: [
    {
      key: "preset",
      label: "Preset",
      kind: "step",
      def: 2,
      stops: ints(0, 4),
      pre: "-p",
      note: "0 เร็วที่สุด 4 ไฟล์เล็กที่สุด และเสียงเหมือนต้นฉบับทุกระดับ",
      tip: tip("codecAdv.tak.preset"),
      size: takSize,
    },
    {
      key: "eval",
      label: "Evaluation",
      kind: "seg",
      def: "Normal",
      opts: ["Normal", "Extra", "Max"],
      note: "ให้ตัวแปลงลองหลายแบบเพิ่มเพื่อหาแบบที่เล็กที่สุด ตอนเล่นถอดเร็วเท่าเดิม",
      tip: tip("codecAdv.tak.eval"),
      size: takSize,
    },
    BITS,
    RATE,
  ],
};
