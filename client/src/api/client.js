import { io } from 'socket.io-client';

const DEVICE_NAME_KEY = 'printshop_device_name';

export function getDeviceLabel() {
  let label = localStorage.getItem(DEVICE_NAME_KEY);
  if (!label) {
    const ua = navigator.userAgent;
    if (/iPhone/i.test(ua)) label = 'iPhone';
    else if (/iPad/i.test(ua)) label = 'iPad';
    else if (/Android/i.test(ua)) label = 'Android Device';
    else if (/Mac/i.test(ua)) label = 'MacBook / Mac';
    else if (/Windows/i.test(ua)) label = 'Windows PC';
    else label = 'Wi-Fi Device';
    localStorage.setItem(DEVICE_NAME_KEY, label);
  }
  return label;
}

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem('printshop_admin_token');
  const headers = {
    'X-Device-Name': getDeviceLabel(),
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(path, {
    ...options,
    headers,
    body: options.body && !(options.body instanceof FormData) ? JSON.stringify(options.body) : options.body
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function uploadFilesWithProgress(files, onProgress) {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    for (const f of files) {
      formData.append('files', f);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload');
    xhr.setRequestHeader('X-Device-Name', getDeviceLabel());

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error('Invalid server response'));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(formData);
  });
}

export const socket = io({
  autoConnect: true,
  reconnection: true,
  reconnectionDelay: 1500
});

