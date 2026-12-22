// 2.8.1: keeps the phone apps' version numbers in step with the game (src/ui/version.ts). Runs in `npm run build:app`.
// Store version = the game version (2.8.1). Build number = major*1000000 + minor*10000 + patch*100 + APP_BUILD (0-99),
// so every upload has a bigger number than the last, as both stores require. Set APP_BUILD to upload the same game
// version again (for example a fixed build for review).
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const m = read('src/ui/version.ts').match(/export const VERSION = '(\d+)\.(\d+)\.(\d+)';/);
if (!m) { console.error('appversion: could not read VERSION from src/ui/version.ts'); process.exit(1); }
const [, a, b, c] = m.map(Number);
const extra = Number(process.env.APP_BUILD ?? 0);
if (!Number.isInteger(extra) || extra < 0 || extra > 99) { console.error('appversion: APP_BUILD must be 0-99'); process.exit(1); }
const name = `${a}.${b}.${c}`;
const code = a * 1000000 + b * 10000 + c * 100 + extra;

const gradle = 'android/app/build.gradle';
let g = read(gradle);
g = g.replace(/versionCode \d+/, `versionCode ${code}`).replace(/versionName "[^"]*"/, `versionName "${name}"`);
writeFileSync(new URL(gradle, root), g);

const pbx = 'ios/App/App.xcodeproj/project.pbxproj';
let x = read(pbx);
x = x.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${name};`).replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${code};`);
writeFileSync(new URL(pbx, root), x);

console.log(`appversion: phone apps set to ${name} (build ${code})`);
