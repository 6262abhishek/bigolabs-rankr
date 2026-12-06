import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const stageDir = path.join(desktopDir, '.stage');

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(path.join(stageDir, 'node_modules'), { recursive: true });
fs.cpSync(path.join(desktopDir, 'dist'), path.join(stageDir, 'dist'), { recursive: true });
fs.cpSync(path.join(desktopDir, 'dist-electron'), path.join(stageDir, 'dist-electron'), {
  recursive: true,
});

const pkg = JSON.parse(fs.readFileSync(path.join(desktopDir, 'package.json'), 'utf8'));
const stagePkg = {
  name: 'bigolabs-rankr-desktop',
  version: pkg.version,
  description: pkg.description,
  homepage: pkg.homepage,
  author: pkg.author,
  main: 'dist-electron/main.js',
};
fs.writeFileSync(path.join(stageDir, 'package.json'), JSON.stringify(stagePkg, null, 2));

const args = process.argv.slice(2).join(' ');
execSync(`npx electron-builder --config "${path.join(desktopDir, 'electron-builder.yml')}" --projectDir "${stageDir}" ${args}`, {
  stdio: 'inherit',
  cwd: desktopDir,
});
