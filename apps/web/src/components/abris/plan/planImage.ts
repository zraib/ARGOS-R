// Le plan à l'écran, en image : les couleurs viennent des tokens de la page, une
// image détachée ne les connaît plus. On les écrit donc dans chaque tracé.

const KEPT = ["fill", "fill-opacity", "stroke", "stroke-opacity", "stroke-dasharray", "stroke-linejoin", "stroke-linecap", "opacity", "display", "font-family", "font-weight", "paint-order"] as const;

/** Une adresse `data:` de l'image, deux fois plus fine que l'écran. */
export function planImage(svg: SVGSVGElement, scale = 2): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const [from, to] = [[svg, ...svg.querySelectorAll<SVGElement>("*")], [copy, ...copy.querySelectorAll<SVGElement>("*")]];
  from.forEach((el, i) => {
    const css = getComputedStyle(el);
    const out = to[i];
    out.removeAttribute("class");
    for (const p of KEPT) out.style.setProperty(p, css.getPropertyValue(p));
    // Un trait d'épaisseur constante se compte en pixels de l'image, plus nombreux qu'à l'écran.
    const width = parseFloat(css.strokeWidth) || 0;
    out.style.strokeWidth = String(el.getAttribute("vector-effect") ? width * scale : width);
    if (el.getAttribute("vector-effect") && css.strokeDasharray !== "none") out.style.strokeDasharray = css.strokeDasharray.split(/[\s,]+/).map((v) => parseFloat(v) * scale).join(" ");
  });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(svg.clientWidth * scale));
  copy.setAttribute("height", String(svg.clientHeight * scale));
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
}
