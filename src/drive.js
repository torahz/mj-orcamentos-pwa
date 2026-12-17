const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

async function request(token, url, options = {}) {
  const response = await fetch(url, {
    ...options, cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const error = new Error(`Google Drive respondeu com erro ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function listAppFiles(token) {
  const files = [];
  const params = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', q: 'trashed = false', fields: 'nextPageToken,files(id,name,modifiedTime)' });
  do {
    const page = await request(token, `${API}?${params}`);
    files.push(...(page.files || []));
    if (!page.nextPageToken) return files;
    params.set('pageToken', page.nextPageToken);
  } while (true);
}

export const downloadFile = (token, id) => request(token, `${API}/${encodeURIComponent(id)}?alt=media`);

export function createFile(token, name, data) {
  const boundary = `mj-${crypto.randomUUID()}`;
  const metadata = { name, mimeType: 'application/json', parents: ['appDataFolder'] };
  const body = [metadata, data].map(part => `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(part)}\r\n`).join('') + `--${boundary}--\r\n`;
  return request(token, `${UPLOAD}?uploadType=multipart&fields=id`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
  });
}
