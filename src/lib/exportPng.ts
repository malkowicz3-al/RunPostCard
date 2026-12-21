// Ten sam SVG co podgląd, z jawnym rozmiarem (domyślnie 1080x1920); area: inny wycinek płótna, w scale pikselach na jednostkę.
export function serialize(svg: SVGSVGElement, area?: [number, number, number, number], scale = 1): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const [x0, y0, x1, y1] = area ?? [0, 0, 1080, 1920];
  if (area) clone.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  clone.setAttribute('width', String((x1 - x0) * scale));
  clone.setAttribute('height', String((y1 - y0) * scale));
  return new XMLSerializer().serializeToString(clone);
}

export function download(blob: Blob, filename: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  // Od razu po click część przeglądarek jeszcze nie zdążyła pobrać pliku.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const PNG_SCALE = 2; // 2160x3840: najmniejsze budynki długiej trasy mają ok. 1 jednostkę

// PNG 2160x3840; bez tła w SVG wynik ma przezroczyste tło (canvas nie jest wypełniany).
export async function pngBlob(svg: SVGSVGElement): Promise<Blob> {
  const svgUrl = URL.createObjectURL(new Blob([serialize(svg, undefined, PNG_SCALE)], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.src = svgUrl;
    await img.decode();

    const canvas = document.createElement('canvas');
    canvas.width = 1080 * PNG_SCALE;
    canvas.height = 1920 * PNG_SCALE;
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    canvas.width = 0; // pamięć płótna od razu, nie przy GC
    if (!blob) throw new Error('PNG export failed');
    return blob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
