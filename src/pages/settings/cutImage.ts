/* ตัดส่วนหนึ่งของรูปในหน้าจอ ความละเอียดเต็ม ไม่เขียนไฟล์ · ใช้ดูสันกล่องเต็มจอ (BUGS ข้อ 773)
   ฝั่งเครื่องจำภาพดูเต็มจอไว้ใบเดียว เปิดใบใหม่ใบเก่าถูกลบ ปกกับสันจึงทำพร้อมกันที่นั่นไม่ได้ */
let last = "";

/** x w เป็นสัดส่วนของความกว้างรูป สูงเต็มภาพ · รอบใหม่คืนที่ของรอบก่อน */
export async function cutColumn(src: string, x: number, w: number): Promise<string> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  const left = Math.round(x * img.naturalWidth),
    width = Math.max(1, Math.round(w * img.naturalWidth));
  const cv = document.createElement("canvas");
  cv.width = width;
  cv.height = img.naturalHeight;
  cv.getContext("2d")?.drawImage(img, left, 0, width, cv.height, 0, 0, width, cv.height);
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, "image/png"));
  if (!blob) throw new Error("ตัดภาพสันไม่ได้");
  if (last) URL.revokeObjectURL(last);
  last = URL.createObjectURL(blob);
  return last;
}
