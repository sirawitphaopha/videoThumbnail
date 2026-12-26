// ใส่โปสเตอร์ในไฟล์ด้วยคำสั่งชุดเดียวกับหน้าใส่โปสเตอร์ (BUGS ข้อ 1238)
export async function poster(t, film, image) {
  const { crop } = await t.invoke("poster_open", { path: image }),
    [x, y, w, h] = crop;
  await t.invoke("poster_render", {
    req: {
      geo: { rotate: 0, flip: false, mode: "crop", x, y, w, h, pad: "#ffffff" },
      format: "jpg",
      quality: 90,
      choose: true,
      sizes: false,
    },
  });
  return t.invoke("poster_apply", {
    req: { path: film, output: "mkv", checkSource: false, checkOutput: false, original: "keep" },
  });
}
