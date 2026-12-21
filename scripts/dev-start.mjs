// Live preview on the laptop (owner): `pnpm dev:phone` — starts Metro for the "InvestSuite Dev" APK.
// Sets APP_VARIANT=dev (app.config.ts → InvestSuite Dev, scheme investsuitedev) on Windows / Mac / Linux alike,
// then runs `expo start --dev-client`. Scan the QR code with the InvestSuite Dev app (same Wi-Fi as the laptop).
// Extra words are passed on, e.g. `pnpm dev:phone --tunnel` when the phone is on another network.
import { spawn } from 'node:child_process';

const child = spawn('npx', ['expo', 'start', '--dev-client', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, APP_VARIANT: 'dev', EXPO_PUBLIC_APP_VARIANT: '' },
});
child.on('exit', (code) => process.exit(code ?? 0));
