import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const output = process.env.EVIDENCE;
await mkdir(output, { recursive: true });

const markers = [
  ['Meadow', '<circle cx="12" cy="12" r="9"/>'],
  ['Ridge', '<path d="M12 2 23 21H1Z"/>'],
  ['Basin', '<path fill-rule="evenodd" d="M2 2H22V22H2Z M6 6H18V18H6Z"/>'],
  ['Grove', '<path d="M9 2H15V9H22V15H15V22H9V15H2V9H9Z"/>'],
];
const palettes = {
  paper: ['#edf1ee', '#ffffff', '#175957'],
  night: ['#0e1e2b', '#193147', '#ffdd83'],
};
function fixture([base, tile, ink]) {
  const tiles = markers.map(([name, shape]) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="${ink}">${shape}</svg>`;
    return `<button aria-pressed="false"><img alt="" width="24" height="24"
      src="data:image/svg+xml,${encodeURIComponent(svg)}"><span>${name}</span></button>`;
  }).join('');
  return `<!doctype html><html lang="en"><title>Survey tiles</title><style>
    body { margin:0; background:${base}; color:${ink}; font:16px sans-serif }
    main { margin:40px auto; max-width:640px; padding:16px }
    h1 { margin:6px 0 24px; font-size:28px }
    section { display:grid; grid-template-columns:repeat(2,1fr); gap:12px }
    @media(min-width:640px) { section { grid-template-columns:repeat(4,1fr) } }
    button { background:${tile}; color:inherit; border:2px solid transparent;
      border-radius:12px; height:112px; display:grid; place-content:center;
      justify-items:center; gap:12px; font:600 16px sans-serif; cursor:pointer }
    button:focus-visible { outline:2px solid; outline-offset:3px }
    button[aria-pressed=true] { border-color:currentColor }
    p { margin:24px 0 }
  </style><main><small>FIELD NOTES / 01</small><h1>Survey tiles</h1>
    <section>${tiles}</section><p role="status">Choose a tile</p></main>
    <script>
      const buttons = document.querySelectorAll('button');
      for (const button of buttons) button.onclick = () => {
        for (const item of buttons) item.setAttribute('aria-pressed', item === button);
        document.querySelector('p').textContent = 'Selected ' + button.textContent.trim();
      };
    </script></html>`;
}

// Sample the composited PNG, including antialiasing, at the device pixel scale.
async function measure(png) {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const luminance = rgb => rgb.slice(0, 3).reduce((sum, byte, i) => {
    const c = byte / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] *
      (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
  const masks = [];
  const dpr = devicePixelRatio;
  const samples = [...document.querySelectorAll('button')].map(button => {
    const img = button.querySelector('img');
    const rect = img.getBoundingClientRect();
    const [x, y, w, h] = [rect.x, rect.y, rect.width, rect.height].map(v => Math.round(v * dpr));
    const bg = luminance(ctx.getImageData(x - 4 * dpr, y, 1, 1).data);
    const rgba = ctx.getImageData(x, y, w, h).data;
    const ratios = Array.from({ length: w * h }, (_, i) => {
      const l = luminance(rgba.subarray(i * 4, i * 4 + 3));
      return (Math.max(bg, l) + 0.05) / (Math.min(bg, l) + 0.05);
    });
    const mask = ratios.map(c => c >= 3);
    masks.push(mask);
    const box = button.getBoundingClientRect();
    return {
      label: button.textContent.trim(), decoded: img.complete && img.naturalWidth === 24,
      cssSize: [rect.width, rect.height], deviceSize: [w, h],
      hitSize: [box.width, box.height],
      hit: button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
      inside: box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight &&
        box.top >= 0 && button.scrollWidth <= button.clientWidth && button.scrollHeight <= button.clientHeight,
      coverageAt3: mask.filter(Boolean).length / mask.length,
      contrastP90: ratios.sort((a, b) => a - b)[Math.floor(ratios.length * 0.9)],
    };
  });
  const distances = [];
  masks.forEach((a, i) => masks.slice(i + 1).forEach((b, j) => {
    const union = a.filter((v, k) => v || b[k]).length;
    const xor = a.filter((v, k) => v !== b[k]).length;
    distances.push({ labels: [samples[i].label, samples[i + j + 1].label], jaccard: union ? xor / union : 0 });
  }));
  return { samples, distances, fits: document.documentElement.scrollWidth <= innerWidth,
    pngSize: [canvas.width, canvas.height], dpr };
}

async function probe(browser, width, dpr, treatment) {
  const viewport = { width, height: width === 320 ? 568 : width === 390 ? 844 : 900 };
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  try {
    await page.setContent(fixture(palettes[treatment]));
    await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
    const screenshot = `visual-${width}-${dpr}x-${treatment}.png`;
    const png = await page.screenshot({ path: join(output, screenshot), scale: 'device' });
    const m = await page.evaluate(measure, png.toString('base64'));
    const controls = [];
    for (const [name] of markers) {
      const button = page.getByRole('button', { name, exact: true });
      await page.keyboard.press('Tab');
      const focused = await button.evaluate(b => b.matches(':focus-visible'));
      const key = controls.length % 2 ? 'Space' : 'Enter';
      await page.keyboard.press(key);
      const selected = await button.getAttribute('aria-pressed') === 'true' &&
        await page.getByRole('button', { pressed: true }).count() === 1 &&
        await page.getByRole('status').textContent() === 'Selected ' + name;
      controls.push({ name, key, focused, selected });
    }
    const pass = m.fits && m.dpr === dpr && m.pngSize[0] === width * dpr &&
      m.pngSize[1] === viewport.height * dpr && m.samples.length === markers.length &&
      m.samples.every(s => s.decoded && s.hit && s.inside && s.hitSize.every(n => n >= 44) &&
        s.cssSize.every(n => n === 24) && s.coverageAt3 >= 0.15 && s.contrastP90 >= 4.5) &&
      m.distances.every(pair => pair.jaccard >= 0.20) && controls.every(c => c.focused && c.selected);
    return { viewport, treatment, screenshot, ...m, controls, pass };
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({ headless: true });
const cases = [];
try {
  for (const width of [320, 390, 1440]) for (const dpr of [1, 2]) {
    for (const treatment of Object.keys(palettes)) {
      cases.push(await probe(browser, width, dpr, treatment));
    }
  }
} finally {
  await browser.close();
}
const summary = {
  probe: 'visual', cases: cases.length, passed: cases.filter(c => c.pass).length,
  minContrastP90: Math.min(...cases.flatMap(c => c.samples.map(s => s.contrastP90))),
  minMaskDistance: Math.min(...cases.flatMap(c => c.distances.map(p => p.jaccard))),
};
await writeFile(join(output, 'visual.json'), JSON.stringify({ summary, cases }, null, 2) + '\n');
console.log('RESULTS ' + JSON.stringify(summary));
if (summary.passed !== 12) process.exitCode = 1;
