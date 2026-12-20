// ข้อผิดพลาดที่จดลงบันทึกการใช้งานต้องอ่านออก (BUGS ข้อ 827.1)
import { expect, test } from "vitest";
import { errText } from "./uilog";

test("ข้อผิดพลาดที่เป็นก้อนข้อมูล จดเนื้อในครบ ไม่ใช่ [object Object]", () => {
  expect(errText({ stage: "source", message: "ไฟล์ต้นทางเสีย" })).toBe('{"stage":"source","message":"ไฟล์ต้นทางเสีย"}');
});

test("ข้อความกับ Error คงข้อความเดิม", () => {
  expect(errText("ดิสก์เต็ม")).toBe("ดิสก์เต็ม");
  expect(errText(new Error("พัง"))).toContain("พัง");
  expect(errText(null)).toBe("null");
});
