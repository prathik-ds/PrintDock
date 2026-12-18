const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const TASK_NAME = 'PrintShopProServer';
const VBS_LAUNCHER = path.join(__dirname, 'run-hidden.vbs');

try {
  execFileSync('schtasks.exe', ['/End', '/TN', TASK_NAME], { stdio: 'ignore' });
} catch {
  // Ignore
}

try {
  execFileSync('schtasks.exe', ['/Delete', '/TN', TASK_NAME, '/F'], { stdio: 'inherit' });
  if (fs.existsSync(VBS_LAUNCHER)) {
    fs.unlinkSync(VBS_LAUNCHER);
  }
  console.log(`✅ Windows auto-start service task "${TASK_NAME}" removed.`);
} catch (err) {
  console.error('❌ Failed to remove Windows service. Run as Administrator.');
  console.error(err.message);
  process.exit(1);
}

