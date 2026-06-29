import { InferenceSession } from 'onnxruntime-node';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const modelsDir = join(here, '..', 'models');

for (const file of process.argv.slice(2)) {
  const path = join(modelsDir, file);
  console.log(`\n=== ${file} ===`);
  const session = await InferenceSession.create(path);
  console.log('inputs:');
  for (const name of session.inputNames) {
    const md = session.inputMetadata?.[name] ?? session._inputMetadata?.[name];
    console.log(' ', name, md?.type, md?.dimensions ?? md?.shape);
  }
  console.log('outputs:');
  for (const name of session.outputNames) {
    const md = session.outputMetadata?.[name] ?? session._outputMetadata?.[name];
    console.log(' ', name, md?.type, md?.dimensions ?? md?.shape);
  }
}
