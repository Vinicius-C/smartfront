import { writeFileSync } from 'node:fs';
import { STYLES } from '../packages/ui/dist/index.js';
writeFileSync(new URL('../packages/ui/dist/styles.css', import.meta.url), STYLES);
