// Cut genuine 120 Hz game recordings and the five-second offline-rendered intro.
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

await mkdir('public/media', { recursive: true })
await mkdir('build/titles', { recursive: true })
const ffmpeg = (...args) =>
  execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', ...args], {
    stdio: 'inherit',
  })
const source = (name) => (name === 'launch' ? 'build/launch.mp4' : 'build/footage/' + name + '.mp4')
const encode = ['-c:v', 'libx264', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
const data = async (path, mime) => 'data:' + mime + ';base64,' + (await readFile(path)).toString('base64')
const logo = await data('public/art/title.svg', 'image/svg+xml')
const font = async (style) =>
  data(
    'node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-' + style + '.woff2',
    'font/woff2',
  )
const base = `<style>
 @font-face{font-family:A;src:url("${await font('normal')}");font-weight:200 900}
 @font-face{font-family:A;src:url("${await font('italic')}");font-weight:200 900;font-style:italic}
 *{margin:0;color:white;text-transform:uppercase}
 section{position:absolute;inset:0;background:linear-gradient(5deg,#031938df,transparent 46%);display:flex;flex-direction:column;justify-content:flex-end;padding:0 78px 77px}
 h1{font:900 italic 78px/.96 A;letter-spacing:-.048em;filter:drop-shadow(0 4px 7px #06143373)}
 p{font:850 19px A;letter-spacing:.16em;margin-bottom:13px;color:#ffd43a}
 b{display:inline-block;background:repeating-linear-gradient(90deg,#ffd331 0 9px,transparent 9px 15px);width:38px;height:18px;margin-right:15px;transform:skewX(-25deg)}
 main{background:radial-gradient(#08244b59,#071d3bdd);position:absolute;inset:0;display:grid;place-content:center;justify-items:center}
 img{width:790px;transform:rotate(-4deg);filter:drop-shadow(0 20px 32px #00123899)}
 h2{font:800 24px A;letter-spacing:.19em;margin-top:46px}
 </style>`
const browser = await chromium.launch()
const tour = ['basin', 'assembly', 'grove', 'reactor', 'isles', 'gravity', 'chrono', 'space']
const regions = [
  'Dormant Basin',
  'Assembly Fields',
  'Canopy Network',
  'Reactor District',
  'Fractured Isles',
  'Gravity Works',
  'Chrono Engine',
  'The Singularity',
]
try {
  const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  async function card(filename, text) {
    await p.setContent(base + text)
    await p.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((img) => img.decode()))
    })
    await p.screenshot({ path: 'build/titles/' + filename + '.png', omitBackground: true })
  }
  const title = (id, label, heading) =>
    card(id, `<section><p><b></b>${label}</p><h1>${heading}</h1></section>`)
  await title('jump', 'Across the islands', 'Find your line')
  await title('secret', 'Beyond the main path', 'Find hidden tech')
  await title('train', 'One perfect run', 'Teach a courier')
  await title('scale', 'Every delivery counts', 'Grow your fleet')
  for (let i = 0; i < 8; i++) await title(tour[i], 'The skyways   /   0' + (i + 1), regions[i])
  await card('end', `<main><img src="${logo}"><h2>Play free in your browser</h2></main>`)
} finally {
  await browser.close()
}

function movie(name, clips, music, offset) {
  let position = 0
  const cards = [],
    args = [],
    filters = []
  for (const [index, [id, start, frames, label]] of clips.entries()) {
    args.push('-i', source(id))
    filters.push(
      `[${index}:v]trim=start_frame=${start}:end_frame=${start + frames},setpts=PTS-STARTPTS,setsar=1,fps=30[v${index}]`,
    )
    if (label) cards.push([label, position / 30, (position + frames) / 30])
    position += frames
  }
  const duration = position / 30
  filters.push(clips.map((_, i) => `[v${i}]`).join('') + `concat=n=${clips.length}:v=1:a=0[cut0]`)
  // Fade just the type. Camera and character movement stay at recorded speed.
  for (const [i, [id, from, to]] of cards.entries()) {
    args.push('-loop', '1', '-framerate', '30', '-t', String(to - from), '-i', 'build/titles/' + id + '.png')
    filters.push(
      `[${clips.length + i}:v]format=rgba,fade=t=in:st=0:d=0.24:alpha=1,fade=t=out:st=${to - from - 0.17}:d=0.16:alpha=1,setpts=PTS-STARTPTS+${from}/TB[card${i}]`,
    )
    filters.push(`[cut${i}][card${i}]overlay=eof_action=pass:enable='between(t,${from},${to})'[cut${i + 1}]`)
  }
  args.push('-ss', String(offset), '-i', 'public/audio/' + music + '.mp3')
  filters.push(`[cut${cards.length}]fade=t=in:st=0:d=0.25,fade=t=out:st=${duration - 0.54}:d=0.53[out]`)
  filters.push(
    `[${clips.length + cards.length}:a]atrim=0:${duration},asetpts=PTS-STARTPTS,afade=t=in:d=0.23,afade=t=out:st=${duration - 1.45}:d=1.44[score]`,
  )
  ffmpeg(
    ...args,
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[out]',
    '-map',
    '[score]',
    '-t',
    String(duration),
    ...encode,
    '-crf',
    '23',
    '-maxrate',
    '5M',
    '-bufsize',
    '10M',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    'public/media/' + name + '.mp4',
  )
  console.log(name, duration.toFixed(2) + 's')
}
movie(
  'trailer',
  [
    ['launch', 0, 150],
    ['cross', 24, 112, 'jump'],
    ['vault', 0, 74, 'secret'],
    ['double', 24, 75],
    ['first', 0, 90, 'train'],
    ['assembly', 2, 49],
    ['hook', 22, 92],
    ['glide', 13, 97],
    ['chrono', 2, 55],
    ['busy', 0, 105, 'scale'],
    ['space', 0, 84, 'end'],
  ],
  'bloom',
  7,
)
movie(
  'tour',
  tour.map((id) => [id, 0, 75, id]),
  'flow',
  19,
)
for (const name of ['double', 'dash', 'hook', 'glide']) {
  ffmpeg(
    '-i',
    source(name),
    '-vf',
    'scale=960:540:flags=lanczos',
    '-an',
    ...encode,
    '-crf',
    '22',
    'public/media/' + name + '.mp4',
  )
}
