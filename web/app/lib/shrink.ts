/** Some hosts refuse a request over 4.5 MB. The server only keeps 2400 pixels, so nothing useful is lost. */
export const ROOM = 4_000_000;

/** Pictures that fit are sent as they are. Larger ones are redrawn, which also drops the location a phone writes into them. */
export async function shrink(files: File[], room = ROOM): Promise<File[]> {
  if (files.reduce((sum, f) => sum + f.size, 0) <= room) return files;
  const out: File[] = [];
  for (const file of files) out.push(file.size <= room / files.length ? file : await redraw(file, room / files.length));
  return out;
}

async function redraw(file: File, most: number): Promise<File> {
  try {
    const picture = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    for (let edge = 2400; edge >= 600; edge *= 0.75) {
      const scale = Math.min(1, edge / Math.max(picture.width, picture.height));
      canvas.width = Math.round(picture.width * scale);
      canvas.height = Math.round(picture.height * scale);
      const pen = canvas.getContext("2d")!;
      pen.fillStyle = "white";
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
      if (small && small.size <= most) return new File([small], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
  } catch { /* the server explains what is wrong with the file */ }
  return file;
}
