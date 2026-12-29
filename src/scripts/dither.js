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

// Closed washes in the original 1672 × 941 painting. Light fabric and bark
// share the paper's brightness, so luminance alone cannot separate them.
const washes = [
  // Trunk and limbs
  [.28, `M0 756 L0 618 Q21 507 67 450 L153 372 L200 271
    L343 203 L373 142 L485 113 L399 66 L472 76 L533 102
    L624 146 L686 190 L829 198 L688 202 L613 160 L526 132
    L409 166 L394 204 L405 237 L269 313 L235 408 L238 428
    L148 496 L97 604 L85 686 L148 662 L174 725 Z`],
  // Robe, belt and folded legs
  [.32, `M375 580 Q410 579 425 606 L442 616 L472 680 L492 692
    L500 715 L531 714 L554 744 L553 791 L487 815 L421 820
    L397 828 L351 808 L301 806 L253 770 L299 712 L292 673
    L331 620 L364 599 Z`],
  // Rock shelf and cliff
  [.34, `M0 775 L54 749 L114 727 L177 711 L263 740 L290 795
    L386 823 L493 813 L554 774 L673 790 L738 809 L762 941 H0 Z`],
  // Distant hills
  [.19, `M635 526 Q720 498 775 522 L896 496 Q982 442 1028 469
    Q1050 481 1100 450 Q1202 387 1301 449 Q1322 457 1368 424
    Q1390 413 1432 439 L1495 446 L1420 483 L1290 523 L1194 548
    L1060 530 Z`],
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
  const left = (source.width - sw) * (mobile ? 0.23 : 0.5);
  const top = (source.height - sh) * (mobile ? 0.5 : 0.6);
  ctx.drawImage(source, left, top, sw, sh, 0, 0, cols, rows);

  const frame = ctx.getImageData(0, 0, cols, rows);
  const pixels = frame.data;
  ctx.clearRect(0, 0, cols, rows);
  ctx.save();
  ctx.scale(cols / sw, rows / sh);
  ctx.translate(-left, -top);
  for (const [opacity, outline] of washes) {
    ctx.globalAlpha = opacity;
    ctx.fill(new Path2D(outline));
  }
  ctx.restore();
  const fill = ctx.getImageData(0, 0, cols, rows).data;
  for (let y = 0; y < rows; y++) {
    const v = (top + y * sh / rows) / source.height;
    for (let x = 0; x < cols; x++) {
      const u = (left + x * sw / cols) / source.width;
      const i = (y * cols + x) * 4;
      // The warm paper has more red than even the pale ink wash.
      // Feather the landscape adjustment in source space so it follows cropping.
      const wash = Math.max(0, Math.min(1, (u - .33) * 20, (.94 - u) * 25,
        (v - .36) * 20, (.9 - v) * 20));
      const strength = (192 + 21 * wash - pixels[i]) / (134 - 45 * wash);
      const stroke = Math.max(0, strength);
      const threshold = (bayer[(y % 4) * 4 + x % 4] + 0.5) / 16;
      const pigment = fill[i + 3] / 255;
      const water = .16 * Math.max(0, 1 - ((u - .69) / .36) ** 2)
        * Math.max(0, Math.min(1, (v - .54) * 16, (.95 - v) * 5));
      // Dither the wash with the strokes, keeping a light tint between dots.
      const tint = pigment + water * (1 - pigment);
      const coverage = Math.min(0.75, stroke + (1 - stroke) * tint * 0.8);
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      // Fade the boundary dot to avoid visible bands across shallow water.
      const dot = Math.max(0, Math.min(1, (coverage - threshold) * 16 + 0.5));
      pixels[i + 3] = 255 * (1 - dot) * (1 - tint * 0.25);
    }
  }
  ctx.putImageData(frame, 0, 0);
  background.classList.add("dither-ready");
}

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
