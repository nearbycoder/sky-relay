// Produce open-codec alternatives for browsers without a system H.264
// decoder. The website requests only one format for any given playback.
import { execFileSync } from 'node:child_process'
import { statSync, renameSync } from 'node:fs'

for (const name of ['double', 'dash', 'hook', 'glide', 'tour', 'trailer']) {
  const src = 'public/media/' + name + '.mp4'
  const out = 'public/media/' + name + '.webm'
  if ((statSync(out, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= statSync(src).mtimeMs) continue
  const target = out + '.partial.webm'
  console.log('Encoding ' + name)
  execFileSync(
    'ffmpeg',
    [
      '-nostdin',
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      src,
      '-vf',
      "scale='min(1280,iw)':-2:flags=lanczos",
      '-c:v',
      'libvpx-vp9',
      '-b:v',
      '0',
      '-crf',
      '34',
      '-row-mt',
      '1',
      '-threads',
      '6',
      '-tile-columns',
      '2',
      '-cpu-used',
      '3',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'libopus',
      '-b:a',
      '144k',
      target,
    ],
    { stdio: 'inherit' },
  )
  renameSync(target, out)
}
