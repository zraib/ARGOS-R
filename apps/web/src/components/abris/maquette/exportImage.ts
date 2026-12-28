// L'image à joindre à un compte rendu : la maquette telle qu'on la voit, son
// ciel, et un cartouche qui dit de quel abri, à quelle date, et que
// l'implantation est une implantation type.

const FONT = "Inter, Amiri, sans-serif";

export async function exportImage(o: { shot: string; root: HTMLElement; title: string; code: string; lines: string[]; file: string; rtl: boolean }): Promise<void> {
  const image = new Image();
  image.src = o.shot;
  await image.decode();
  const [w, h] = [image.naturalWidth, image.naturalHeight];
  const k = w / Math.max(1, o.root.clientWidth);
  const band = Math.round((30 + o.lines.length * 17) * k);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h + band;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("canvas 2d");
  // Le ciel et les encres sont ceux de l'écran : rien n'est réinventé ici.
  const sky = getComputedStyle(o.root).backgroundImage.match(/rgba?\([^)]+\)/g) ?? [];
  const fade = g.createLinearGradient(0, 0, 0, h);
  sky.forEach((c, i) => fade.addColorStop(sky.length > 1 ? i / (sky.length - 1) : 0, c));
  g.fillStyle = sky.length > 0 ? fade : getComputedStyle(o.root).backgroundColor;
  g.fillRect(0, 0, w, h);
  g.drawImage(image, 0, 0);
  const token = (name: string) => `rgb(${getComputedStyle(o.root).getPropertyValue(name).trim().split(/\s+/).join(",")})`;
  g.fillStyle = token("--surface");
  g.fillRect(0, h, w, band);
  g.direction = o.rtl ? "rtl" : "ltr";
  g.textBaseline = "alphabetic";
  g.textAlign = "start";
  const x = o.rtl ? w - 14 * k : 14 * k;
  g.fillStyle = token("--fg");
  g.font = `600 ${14 * k}px ${FONT}`;
  g.fillText(`${o.code} · ${o.title}`, x, h + 20 * k, w - 28 * k);
  g.fillStyle = token("--fg-2");
  g.font = `400 ${11.5 * k}px ${FONT}`;
  o.lines.forEach((line, i) => g.fillText(line, x, h + (38 + i * 17) * k, w - 28 * k));
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("toBlob");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = o.file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
