const os = require('os');
const { execFile } = require('child_process');
const { promisify } = require('util');
const QRCode = require('qrcode');
const { Bonjour } = require('bonjour-service');
const config = require('../config');
const logger = require('../logger');

const execFileAsync = promisify(execFile);

let bonjourInstance = null;
let publishedService = null;

function getLocalNetworkInterfaces() {
  const interfaces = os.networkInterfaces();
  const results = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        const lowerName = name.toLowerCase();
        const isWifi =
          lowerName.includes('wi-fi') ||
          lowerName.includes('wifi') ||
          lowerName.includes('wlan') ||
          lowerName.includes('wireless');
        const isVirtual =
          lowerName.includes('vethernet') ||
          lowerName.includes('vmware') ||
          lowerName.includes('virtualbox') ||
          lowerName.includes('wsl') ||
          lowerName.includes('docker');

        results.push({
          interface: name,
          ip: addr.address,
          netmask: addr.netmask,
          mac: addr.mac,
          isWifi,
          isVirtual
        });
      }
    }
  }

  // Prefer active Wi-Fi, then physical Ethernet, then virtual adapters
  results.sort((a, b) => {
    if (a.isVirtual !== b.isVirtual) return a.isVirtual ? 1 : -1;
    if (a.isWifi !== b.isWifi) return a.isWifi ? -1 : 1;
    return 0;
  });

  return results;
}

function getPrimaryServerInfo(activePort) {
  const ifaces = getLocalNetworkInterfaces();
  const primary = ifaces[0] || { ip: '127.0.0.1', interface: 'Loopback', isWifi: false };
  const protocol = config.server.httpsEnabled ? 'https' : 'http';
  const portSuffix =
    (protocol === 'http' && activePort === 80) || (protocol === 'https' && activePort === 443)
      ? ''
      : `:${activePort}`;

  const url = `${protocol}://${primary.ip}${portSuffix}`;
  const mdnsUrl = `${protocol}://${config.server.mdnsHostname}.local${portSuffix}`;

  return {
    hostname: os.hostname(),
    mdnsHostname: `${config.server.mdnsHostname}.local`,
    primaryIp: primary.ip,
    primaryInterface: primary.interface,
    wifiConnected: ifaces.some((i) => i.isWifi),
    port: activePort,
    protocol,
    url,
    mdnsUrl,
    interfaces: ifaces
  };
}

async function generateServerQrCode(url) {
  return QRCode.toDataURL(url, {
    width: 300,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' }
  });
}

/**
 * Discovers devices currently visible on the local Wi-Fi / LAN via ARP table.
 */
async function getConnectedLanDevices() {
  try {
    const { stdout } = await execFileAsync('arp', ['-a'], { timeout: 5000 });
    const devices = [];
    const lines = stdout.split(/\r?\n/);
    const regex = /^\s*(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F:-]{17})\s+(dynamic|static)/;

    for (const line of lines) {
      const match = line.match(regex);
      if (!match) continue;
      const [, ip, mac, type] = match;
      // Exclude multicast / broadcast
      const firstOctet = parseInt(ip.split('.')[0], 10);
      if (firstOctet >= 224 || ip.endsWith('.255')) continue;
      devices.push({ ip, mac: mac.toLowerCase(), type });
    }
    return devices;
  } catch (err) {
    logger.debug('ARP device discovery unavailable', { error: err.message });
    return [];
  }
}

function startMdnsBroadcast(activePort) {
  try {
    bonjourInstance = new Bonjour();
    publishedService = bonjourInstance.publish({
      name: config.server.shopName || 'PrintDock',
      type: 'http',
      port: activePort,
      host: `${config.server.mdnsHostname}.local`,
      txt: {
        path: '/',
        version: '1.0.0'
      }
    });
    logger.info('mDNS/Bonjour service published', {
      host: `${config.server.mdnsHostname}.local`,
      port: activePort
    });
  } catch (err) {
    logger.warn('Failed to start mDNS/Bonjour broadcast', { error: err.message });
  }
}

function stopMdnsBroadcast() {
  try {
    if (publishedService && typeof publishedService.stop === 'function') {
      publishedService.stop();
    }
    if (bonjourInstance) {
      bonjourInstance.destroy();
    }
  } catch {
    // Ignore shutdown errors
  }
}

module.exports = {
  getLocalNetworkInterfaces,
  getPrimaryServerInfo,
  generateServerQrCode,
  getConnectedLanDevices,
  startMdnsBroadcast,
  stopMdnsBroadcast
};

