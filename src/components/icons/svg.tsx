/* กรอบวาดไอคอนเส้นชุดเดิม ใช้กับทุกไฟล์ในโฟลเดอร์นี้ (แบ่งจาก components/icons.tsx BUGS ข้อ 792) */
export type P = { size?: number; stroke?: string; width?: number };
export const svg = (size: number, w: number, stroke: string, children: React.ReactNode) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={stroke}
    strokeWidth={w}
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);
