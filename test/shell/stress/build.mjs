// 把壓力測試頁打包成 dist/。之後 node tools/build/publish.js 07-stress。要先 npm run assets:get
import { dist, keysNow } from '../demo/dist.mjs';
import { FILES, TERRAIN } from './field.js';
import { files } from './pack.mjs';
const keys = keysNow(), { made, blocks, none } = await files(process.argv[2] ?? '../../assets/', (name) => keys[name]);
dist({ take: [...FILES, ...TERRAIN.flatMap((t) => ['height.bin', 'ground.png'].map((f) => `packs/pacific/terrain/${t}/${f}`)), ...['arms.js', 'content.js', 'seat-air.js', ...['arms.js', 'field.js', 'page.js', 'pilot.js', 'report.js'].map((f) => `stress/${f}`)].map((f) => `test/shell/${f}`)], page: 'test/shell/stress/index.html', made: { ...made, ...Object.fromEntries([...blocks].map(([f, b]) => [`blocks/${f}`, b])) }, none });
