import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';
import { scaffold, type Framework } from '../packages/cli/src/scaffold';

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Compile the actual generated application files, not a hand-maintained component copy. */
export function starterFixture(framework: Framework): string {
  mkdirSync(resolve(projectRoot, '.artifacts'), { recursive: true });
  const dir = mkdtempSync(resolve(projectRoot, '.artifacts/starter-'));
  const files = scaffold(framework);
  for (const file of files) {
    const target = resolve(dir, file.path);
    mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, file.content);
    if (!/\.(tsx?|vue)$/.test(file.path) || framework === 'angular') continue;
    const content = file.path.endsWith('.vue') ? file.content.split('<script lang="ts">')[1].split('</script>')[0] : file.content;
    const compiled = ts.transpileModule(content, {
      fileName: file.path.replace('.vue', '.ts'),
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    writeFileSync(target.replace(/\.(tsx?|vue)$/, '.js'), javascriptImports(compiled));
  }
  if (framework === 'angular') compileAngular(dir);
  return dir;
}

function javascriptImports(content: string): string {
  return content.replace(/import ['"]\.\/smartfront\.css['"];?\r?\n/g, '')
    .replace(/(from\s+['"])(\.[^'"]+)(['"])/g, '$1$2.js$3');
}

function compileAngular(dir: string): void {
  const config = {
    compilerOptions: {
      target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true,
      experimentalDecorators: true, skipLibCheck: true, outDir: './compiled', baseUrl: projectRoot,
      paths: {
        '@angular/*': ['node_modules/@angular/*'], '@smartfront/angular': ['packages/angular/dist/index.d.ts'],
        '@smartfront/core': ['packages/core/dist/index.d.ts'],
      },
    },
    angularCompilerOptions: { strictTemplates: true },
    files: ['src/smartfront/smartfront.component.ts', 'src/smartfront/smartfront.config.ts'],
  };
  writeFileSync(resolve(dir, 'tsconfig.json'), JSON.stringify(config));
  const result = spawnSync(process.execPath, [
    resolve(projectRoot, 'node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js'), '-p', resolve(dir, 'tsconfig.json'),
  ], { cwd: projectRoot, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  for (const file of ['smartfront.component.js', 'smartfront.config.js', 'smartfront.ui.js', 'modules/example.smartfront.js']) {
    const path = resolve(dir, 'compiled', file);
    writeFileSync(path, javascriptImports(readFileSync(path, 'utf8')));
  }
}
