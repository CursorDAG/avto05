import { InferenceSession, Tensor } from 'onnxruntime-node';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const modelsDir = join(here, '..', 'models');

async function run(file, inputName, dims) {
  console.log(`\n=== ${file} @ ${dims.join('x')} ===`);
  const session = await InferenceSession.create(join(modelsDir, file));
  const n = dims.reduce((a, b) => a * b, 1);
  const data = new Float32Array(n);
  const feeds = { [inputName]: new Tensor('float32', data, dims) };
  const out = await session.run(feeds);
  for (const [name, t] of Object.entries(out)) {
    console.log(' ', name, 'dims=', t.dims, 'type=', t.type, 'len=', t.data.length);
  }
}

await run('scrfd_500m.onnx', 'input.1', [1, 3, 640, 640]);
await run('yolos-plate.onnx', 'pixel_values', [1, 3, 512, 864]);
