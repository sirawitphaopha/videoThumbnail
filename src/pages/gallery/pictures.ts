/* เปิดภาพแล้ววาดลงผืนผ้าใบ ใช้ทำหน้าปกของภาพเคลื่อนไหวกับภาพเคลื่อนไหวของฉาก (BUGS ข้อ 1113) */

export const loadPicture = (src: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const im = new Image();
    // ไม่ใส่แล้วอ่านภาพกลับจากผืนผ้าใบไม่ได้
    im.crossOrigin = "anonymous";
    im.onload = () => ok(im);
    im.onerror = () => no(new Error("เปิดภาพไม่ได้"));
    im.src = src;
  });

/** ภาพเคลื่อนไหวได้เฟรมแรก */
export function canvasOf(im: HTMLImageElement, height = im.naturalHeight): HTMLCanvasElement {
  const canvas = document.createElement("canvas"),
    pen = canvas.getContext("2d", { alpha: false });
  if (!pen || !im.naturalWidth || !im.naturalHeight) throw new Error("ภาพไม่มีขนาด");
  canvas.height = Math.min(height, im.naturalHeight);
  canvas.width = Math.max(1, Math.round((im.naturalWidth * canvas.height) / im.naturalHeight));
  pen.drawImage(im, 0, 0, canvas.width, canvas.height);
  return canvas;
}
