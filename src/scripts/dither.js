const background = document.querySelector('.site-background');
const source = new Image();
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const bayer = [
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5,
];

function render() {
  const { clientWidth: w, clientHeight: h } = background;
  if (!w || !h) return;
  const mobile = matchMedia('(max-width: 600px)').matches;
  // Keep every Bayer cell the same number of physical pixels. Stretching
  // the grid to fit the viewport can double alternating rows halfway down.
  const ratio = window.devicePixelRatio;
  const pitch = Math.max(1, Math.round((mobile ? 1.2 : 1.5) * ratio));
  const cols = canvas.width = Math.ceil(w * ratio / pitch);
  const rows = canvas.height = Math.ceil(h * ratio / pitch);
  canvas.style.width = `${cols * pitch / ratio}px`;
  canvas.style.height = `${rows * pitch / ratio}px`;
  const scale = Math.max(w / source.width, h / source.height);
  const sw = w / scale, sh = h / scale;
  ctx.drawImage(source, (source.width - sw) * (mobile ? 0.23 : 0.5),
    (source.height - sh) * (mobile ? 0.5 : 0.6), sw, sh, 0, 0, cols, rows);

  const frame = ctx.getImageData(0, 0, cols, rows);
  const pixels = frame.data;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const luma = 0.2126 * pixels[i] + 0.7152 * pixels[i+1] + 0.0722 * pixels[i+2];
      // Map the parchment and dark ink to opposite ends of the Bayer grid.
      // Reserve at least four paper cells per tile, even in the darkest strokes.
      const coverage = Math.min(0.75, (204 - luma) / 180);
      const threshold = (bayer[(y % 4) * 4 + x % 4] + 0.5) / 16;
      pixels.set(coverage > threshold ? ink : paper, i);
    }
  }
  ctx.putImageData(frame, 0, 0);
  background.classList.add("dither-ready");
}

const ink = [0, 0, 0, 0];
const paper = [255, 255, 255, 224];
if (background && ctx) {
  source.onload = () => {
    background.append(canvas);
    new ResizeObserver(render).observe(background);
    function watchResolution() {
      const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      query.addEventListener('change', () => {
        render();
        watchResolution();
      }, { once: true });
    }
    watchResolution();
  };
  source.src = '/images/pine-scholar.png';
}
