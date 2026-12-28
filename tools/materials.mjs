// Run the same Blood WebAssembly kernel on contributors' machines and in CI.
import { readFile, mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const {
  instance: { exports: e },
} = await WebAssembly.instantiate(await readFile('public/relay.wasm'))
e.__wasm_call_ctors()
const size = 384,
  px = size * size
const scratch = e.blood_alloc(px * 8, 16),
  orm = e.blood_alloc(px * 4, 16),
  normal = e.blood_alloc(px * 4, 16)
await mkdir('public/materials', { recursive: true })
for (const [kind, name] of ['ceramic', 'basalt', 'lagoon'].entries()) {
  e.relay_material(scratch, px, orm, px * 4, normal, px * 4, size, kind)
  for (const [suffix, ptr] of [
    ['surface', orm],
    ['normal', normal],
  ]) {
    const source = Buffer.from(e.memory.buffer, ptr, px * 4)
    if (!source.some((c) => c > 0)) throw Error('No material output')
    await sharp(source, { raw: { width: size, height: size, channels: 4 } })
      .removeAlpha()
      .png({ compressionLevel: 9 })
      .toFile('public/materials/' + name + '-' + suffix + '.png')
  }
}
for (const [ptr, s] of [
  [scratch, px * 8],
  [orm, px * 4],
  [normal, px * 4],
])
  e.blood_free(ptr, s)
