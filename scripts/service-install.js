const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_ENTRY = path.join(ROOT_DIR, 'server', 'index.js');
const TASK_NAME = 'PrintShopProServer';
const VBS_LAUNCHER = path.join(ROOT_DIR, 'scripts', 'run-hidden.vbs');

// Create a small VBS wrapper so node.exe runs completely hidden with zero console window on boot
const vbsContent = `Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "${ROOT_DIR.replace(/\\/g, '\\\\')}"
WshShell.Run """${process.execPath.replace(/\\/g, '\\\\')}"" ""${SERVER_ENTRY.replace(/\\/g, '\\\\')}""", 0, False
`;
fs.writeFileSync(VBS_LAUNCHER, vbsContent, 'utf8');

try {
  // Remove existing task if present
  try {
    execFileSync('schtasks.exe', ['/Delete', '/TN', TASK_NAME, '/F'], { stdio: 'ignore' });
  } catch {
    // Ignore if it didn't exist
  }

  // Register task to run at system startup with highest privileges
  execFileSync(
    'schtasks.exe',
    [
      '/Create',
      '/TN',
      TASK_NAME,
      '/TR',
      `wscript.exe "${VBS_LAUNCHER}"`,
      '/SC',
      'ONSTART',
      '/RU',
      'SYSTEM',
      '/RL',
      'HIGHEST',
      '/F'
    ],
    { stdio: 'inherit' }
  );

  console.log(`✅ Windows auto-start service task "${TASK_NAME}" installed.`);
  console.log('   Starting service now...');
  execFileSync('schtasks.exe', ['/Run', '/TN', TASK_NAME], { stdio: 'inherit' });
  console.log('✅ PrintDock Server is now running in the background.');
} catch (err) {
  console.error('❌ Failed to install Windows service. Please run this command as Administrator.');
  console.error(err.message);
  process.exit(1);
}

