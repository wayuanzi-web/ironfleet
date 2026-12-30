// 把試玩頁打包成 dist/。之後 node tools/build/publish.js 07-shell。要先 npm run assets:get
import { FILES } from '../content.js';
import { dist, keysNow } from './dist.mjs';
import { files } from './pack.mjs';
const keys = keysNow(), made = files(process.argv[2] ?? '../../assets/', (name) => keys[name]);
dist({ take: [...FILES, ...['arms.js', 'content.js', 'seat-air.js', 'demo/main.js'].map((f) => `test/shell/${f}`)], page: 'test/shell/demo/index.html', made, none: Object.entries(JSON.parse(made['model.json']).rows).filter(([, r]) => !r).map(([id]) => id) });
