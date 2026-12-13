const { spawnSync } = require('node:child_process');
const { copyFileSync, mkdirSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');
const android = join(root, 'android');
const tasks = [':app:assembleDebug', ':app:bundleRelease'];
const onWindows = process.platform === 'win32';
const build = onWindows
  ? spawnSync('cmd.exe', ['/d', '/c', 'gradlew.bat', ...tasks], { cwd: android, stdio: 'inherit' })
  : spawnSync('sh', ['gradlew', ...tasks], { cwd: android, stdio: 'inherit' });

if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);

const outputs = join(android, 'app', 'build', 'outputs');
const dist = join(root, 'builds');
mkdirSync(dist, { recursive: true });
copyFileSync(join(outputs, 'apk', 'debug', 'app-debug.apk'), join(dist, 'MakiBay-debug.apk'));
copyFileSync(join(outputs, 'bundle', 'release', 'app-release.aab'), join(dist, 'MakiBay-release-unsigned.aab'));
console.log('Saved the Android test APK and unsigned release bundle in builds/.');
