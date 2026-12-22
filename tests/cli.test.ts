import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import ts from 'typescript';
import { reactBootstrap, scaffold } from '../packages/cli/src/scaffold';
import { detectPackageManager, managerCommand, managerOverride } from '../packages/cli/src/packageManager';
const root = fileURLToPath(new URL('..', import.meta.url));
const installEnv = (path: string) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'npm_execpath')), npm_execpath: path });
it('initializes a guide noninteractively without overwriting application files', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-')); const manifest = { dependencies: { react: '^18.3.1', '@smartfront/react': '0.1.0' } };
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify(manifest));
  const cli = resolve(root, 'packages/cli/dist/index.js'); const run = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
  expect(run(['init', '--yes', '--skip-install']).status).toBe(0); expect(readFileSync(resolve(dir, 'smartfront.setup.md'), 'utf8')).toContain('@smartfront/react');
  expect(run(['init', '--yes']).status).toBe(1); expect(JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8'))).toEqual(manifest); expect(run(['doctor']).status).toBe(0);
});
it.each([
  ['react', { react: '*' }, 'Smartfront.tsx'], ['vue', { vue: '*' }, 'SmartfrontChat.vue'],
  ['angular', { '@angular/core': '*' }, 'smartfront.component.ts'],
] as const)('previews and generates %s modules without overwriting existing files', (framework, deps, integration) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-'));
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify({ dependencies: deps })); writeFileSync(resolve(dir, 'pnpm-lock.yaml'), '');
  const run = (...args: string[]) => spawnSync(process.execPath, [resolve(root, 'packages/cli/dist/index.js'), ...args], { cwd: dir, encoding: 'utf8' });
  const preview = run('init', '--dry-run', '--integrate'); expect(preview.status).toBe(0);
  expect(preview.stdout).toContain(`Detected ${framework}`); expect(preview.stdout).toContain('package manager: pnpm');
  expect(preview.stdout).toContain('Bootstrap requires a manual change'); expect(existsSync(resolve(dir, 'src'))).toBe(false);
  expect(run('init', '--yes', '--skip-install').status).toBe(0);
  expect(readFileSync(resolve(dir, 'src/smartfront/modules/example.smartfront.ts'), 'utf8')).toContain('defineSmartModule');
  expect(readFileSync(resolve(dir, `src/smartfront/${integration}`), 'utf8')).toContain('SmartChat');
  expect(run('init', '--yes', '--skip-install').status).toBe(1);
});
it('previews an authorized recognized React bootstrap and applies only that change', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-')); mkdirSync(resolve(dir, 'src'));
  const before = "import { createRoot } from 'react-dom/client';\nimport { App } from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);\n";
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify({ dependencies: { react: '*' } })); writeFileSync(resolve(dir, 'src/main.tsx'), before);
  const run = (...args: string[]) => spawnSync(process.execPath, [resolve(root, 'packages/cli/dist/index.js'), ...args], { cwd: dir, encoding: 'utf8' });
  const preview = run('init', '--dry-run', '--integrate'); expect(preview.stdout).toContain('UPDATE src/main.tsx');
  expect(readFileSync(resolve(dir, 'src/main.tsx'), 'utf8')).toBe(before);
  expect(run('init', '--yes', '--skip-install', '--integrate').status).toBe(0);
  expect(readFileSync(resolve(dir, 'src/main.tsx'), 'utf8')).toBe(reactBootstrap(before));
});
it('installs only missing dependencies using the detected package manager command', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-'));
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify({ packageManager: 'npm@10.0.0', dependencies: { react: '*', '@smartfront/react': '*' } }));
  const fakeNpm = resolve(dir, 'install.cjs'); writeFileSync(fakeNpm, "require('node:fs').writeFileSync('installed.json', JSON.stringify(process.argv.slice(2)));");
  const result = spawnSync(process.execPath, [resolve(root, 'packages/cli/dist/index.js'), 'init', '--yes'], { cwd: dir, encoding: 'utf8', env: installEnv(fakeNpm) });
  expect(result.status, result.stderr).toBe(0); expect(JSON.parse(readFileSync(resolve(dir, 'installed.json'), 'utf8'))).toEqual(['install', '@smartfront/core']);
});
it('declines unapproved plans and fails closed on installation errors', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-')); writeFileSync(resolve(dir, 'package.json'), JSON.stringify({ dependencies: { react: '*' } }));
  const cli = resolve(root, 'packages/cli/dist/index.js');
  expect(spawnSync(process.execPath, [cli, 'init'], { cwd: dir, input: 'n\n' }).status).toBe(0); expect(existsSync(resolve(dir, 'src'))).toBe(false);
  const fakeNpm = resolve(dir, 'install.cjs'); writeFileSync(fakeNpm, "process.exit(process.argv.includes('--version') ? 0 : 1);");
  const result = spawnSync(process.execPath, [cli, 'init', '--yes'], { cwd: dir, env: installEnv(fakeNpm), encoding: 'utf8' });
  expect(result.status).toBe(1); expect(result.stderr).toContain('installation failed'); expect(existsSync(resolve(dir, 'src'))).toBe(false);
});
it('does not rewrite unrecognized or already-integrated bootstraps', () => {
  expect(reactBootstrap('root.render(<App />)')).toBeUndefined();
  expect(reactBootstrap("createRoot(x).render(<App />); import App from './Other';")).toBeUndefined();
  expect(reactBootstrap("import App from './App'; createRoot(x).render(<><App /><App /></>); ")).toBeUndefined();
  expect(scaffold('angular').map((file) => file.path)).toContain('src/smartfront/smartfront.config.ts');
});
it.each(['react', 'vue', 'angular'] as const)('scaffolds a complete customizable %s assistant instead of a bare input', (framework) => {
  const files = scaffold(framework); const integration = files.find((file) => /Smartfront\.tsx|SmartfrontChat\.vue|smartfront\.component\.ts/.test(file.path))!;
  expect(integration.content).toContain('SmartChatPanel');
  expect(integration.content).toContain('smartfront-widget-launcher');
  expect(integration.content).toContain('aria-expanded');
  expect(integration.content).toContain('Close assistant');
  expect(integration.content).toContain('Escape');
  expect(integration.content).not.toContain('smartfront-input');
  expect(files.find((file) => file.path.endsWith('smartfront.ui.ts'))!.content).toContain('Ask Smartfront');
  expect(files.find((file) => file.path.endsWith('smartfront.css'))!.content).toContain('100dvh');
  const guide = files.find((file) => file.path === 'smartfront.setup.md')!.content;
  expect(guide).toContain('Closing it keeps');
  expect(guide).toContain('@smartfront/server');
  expect(guide).toContain('OPENROUTER_API_KEY');
  expect(guide).toContain('POST /api/smartfront');
  expect(guide).toContain('Implement Smartfront for {feat}');
  const config = files.find((file) => file.path.endsWith('smartfront.config.ts'))!.content;
  expect(config).toContain("endpoint: '/api/smartfront'");
  expect(config).not.toContain('OPENROUTER_API_KEY');
  expect(files.find((file) => file.path.endsWith('example.smartfront.ts'))!.content).toContain("examples: ['What time is it?']");
});
it('recognizes AST bootstraps with StrictMode/const roots and ignores code in comments', () => {
  const imports = "import { createRoot } from 'react-dom/client'; import App from './App';";
  const input = `'use client';\n${imports}\nconst root = createRoot(document.body); root.render(<StrictMode><App /></StrictMode>);`;
  expect(reactBootstrap(input)).toContain('<StrictMode><Smartfront><App /></Smartfront></StrictMode>');
  expect(reactBootstrap(input)?.startsWith("'use client';")).toBe(true);
  expect(reactBootstrap(`${imports}\n// createRoot(document.body).render(<App />);`)).toBeUndefined();
  expect(reactBootstrap(`${imports}\nother.render(<App />);`)).toBeUndefined();
  expect(reactBootstrap(`${imports}\ncreateRoot(document.body).render(make(<App />));`)).toBeUndefined();
});

it.each([['--package-manager', 'npm'], ['--package-manager=npm']])('overrides conflicting package-manager hints with %j', (...flags) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-'));
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify({ packageManager: 'pnpm@10.0.0', dependencies: { react: '*' } }));
  writeFileSync(resolve(dir, 'pnpm-lock.yaml'), ''); writeFileSync(resolve(dir, 'package-lock.json'), '{}');
  const fakeNpm = resolve(dir, 'install.cjs');
  writeFileSync(fakeNpm, "const fs = require('node:fs'); const file = 'commands.json'; const calls = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []; calls.push(process.argv.slice(2)); fs.writeFileSync(file, JSON.stringify(calls));");
  const result = spawnSync(process.execPath, [resolve(root, 'packages/cli/dist/index.js'), 'init', '--yes', ...flags], { cwd: dir, encoding: 'utf8', env: installEnv(fakeNpm) });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('package manager: npm');
  expect(JSON.parse(readFileSync(resolve(dir, 'commands.json'), 'utf8'))).toEqual([['--version'], ['install', '@smartfront/core', '@smartfront/react']]);
  expect(existsSync(resolve(dir, 'src/smartfront/Smartfront.tsx'))).toBe(true);
});

it('reports an unavailable manager before prompting or changing application files', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-'));
  const manifest = JSON.stringify({ dependencies: { react: '*' } });
  writeFileSync(resolve(dir, 'package.json'), manifest); writeFileSync(resolve(dir, 'pnpm-lock.yaml'), '');
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path')), PATH: dir };
  const result = spawnSync(process.execPath, [resolve(root, 'packages/cli/dist/index.js'), 'init'], { cwd: dir, encoding: 'utf8', input: 'y\n', env });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Package manager pnpm is not available');
  expect(result.stderr).toContain('--package-manager npm');
  expect(result.stderr).toContain('--skip-install');
  expect(result.stdout).not.toContain('Apply this plan?');
  expect(existsSync(resolve(dir, 'src'))).toBe(false);
  expect(readFileSync(resolve(dir, 'package.json'), 'utf8')).toBe(manifest);
});

it('keeps declared manager and lockfile detection unless explicitly overridden', async () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-'));
  expect(await detectPackageManager(dir)).toBe('npm');
  writeFileSync(resolve(dir, 'pnpm-lock.yaml'), '');
  expect(await detectPackageManager(dir)).toBe('pnpm');
  expect(await detectPackageManager(dir, 'yarn@4.0.0')).toBe('yarn');
  expect(await detectPackageManager(dir, 'yarn@4.0.0', 'npm')).toBe('npm');
  expect(managerOverride(['--package-manager=bun'])).toBe('bun');
  expect(managerOverride(['--skip-install'])).toBeUndefined();
  expect(() => managerOverride(['--package-manager'])).toThrow('requires npm, pnpm, yarn or bun');
  expect(() => managerOverride(['--package-manager', 'npm & whoami'])).toThrow();
});

it('launches Windows manager shims without shell:true or unsafe command arguments', () => {
  expect(managerCommand('pnpm', ['add', '@smartfront/core'], 'win32', {})).toEqual({
    file: 'cmd.exe', args: ['/d', '/s', '/c', 'pnpm add @smartfront/core'],
  });
  expect(() => managerCommand('pnpm', ['add', '&whoami'], 'win32', {})).toThrow();
  expect(managerCommand('npm', ['install'], 'win32', { npm_execpath: 'C:/npm cli.js' })).toEqual({
    file: process.execPath, args: ['C:/npm cli.js', 'install'],
  });
  expect(managerCommand('npm', ['install'], 'win32', { npm_execpath: '/pnpm.cjs', npm_config_user_agent: 'pnpm/10.0.0' }).file).toBe('cmd.exe');
  expect(managerCommand('yarn', ['add', '@smartfront/core'], 'linux', {})).toEqual({ file: 'yarn', args: ['add', '@smartfront/core'] });
});

it.runIf(process.platform === 'win32')('runs a Windows manager shim from a PATH containing spaces without DEP0190', () => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-'));
  const bin = resolve(dir, 'manager bin'); mkdirSync(bin);
  writeFileSync(resolve(dir, 'package.json'), JSON.stringify({ dependencies: { react: '*' } }));
  writeFileSync(resolve(bin, 'pnpm.cmd'), `@"${process.execPath}" "%~dp0install.cjs" %*\r\n`);
  writeFileSync(resolve(bin, 'install.cjs'), "const fs = require('node:fs'); const file = 'commands.json'; const calls = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []; calls.push(process.argv.slice(2)); fs.writeFileSync(file, JSON.stringify(calls));");
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path')), PATH: bin };
  const result = spawnSync(process.execPath, [resolve(root, 'packages/cli/dist/index.js'), 'init', '--yes', '--package-manager', 'pnpm'], { cwd: dir, encoding: 'utf8', env });
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).not.toContain('DEP0190');
  expect(JSON.parse(readFileSync(resolve(dir, 'commands.json'), 'utf8'))).toEqual([['--version'], ['add', '@smartfront/core', '@smartfront/react']]);
  expect(existsSync(resolve(dir, 'src/smartfront/Smartfront.tsx'))).toBe(true);
});

it.each(['react', 'vue'] as const)('generates %s integration code that typechecks against the SDK', { timeout: 30_000 }, (framework) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'smartfront-cli-types-'));
  const files = scaffold(framework).filter((file) => /\.(tsx?|vue)$/.test(file.path)).map((file) => {
    if (!file.path.endsWith('.vue')) return file;
    return { path: file.path.replace('.vue', '.ts'), content: file.content.split('<script lang="ts">')[1].split('</script>')[0] };
  });
  for (const file of files) {
    const target = resolve(dir, file.path);
    mkdirSync(resolve(target, '..'), { recursive: true }); writeFileSync(target, file.content);
  }
  const program = ts.createProgram(files.map((file) => resolve(dir, file.path)), {
    noEmit: true, strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX,
    baseUrl: root, paths: {
      '@smartfront/*': ['packages/*/dist/index.d.ts'],
      vue: ['node_modules/vue/dist/vue.d.ts'],
      react: ['node_modules/@types/react/index.d.ts'], 'react/jsx-runtime': ['node_modules/@types/react/jsx-runtime.d.ts'],
    },
  });
  const errors = ts.getPreEmitDiagnostics(program).filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  expect(errors.map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))).toEqual([]);
});
