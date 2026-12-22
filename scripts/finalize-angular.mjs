import { readFileSync, writeFileSync } from 'node:fs';
const path = new URL('../packages/angular/dist/package.json', import.meta.url);
const manifest = JSON.parse(readFileSync(path, 'utf8'));
delete manifest.main;
writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
