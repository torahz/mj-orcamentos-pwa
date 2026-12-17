import { db } from './db.js';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
let scriptReady;
let session;

export const isGoogleConfigured = () => Boolean(CLIENT_ID?.endsWith('.apps.googleusercontent.com'));
export const isLoggedIn = () => Boolean(session && session.expiresAt > Date.now());
export const getAccessToken = () => isLoggedIn() ? session.token : null;
export const getGoogleEmail = () => isLoggedIn() ? session.email : '';

export function initAuth() {
  if (!isGoogleConfigured() || !navigator.onLine || scriptReady) return;
  scriptReady = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = resolve;
    script.onerror = () => { script.remove(); scriptReady = undefined; reject(new Error('Não foi possível carregar o login Google.')); };
    document.head.append(script);
  });
  scriptReady.catch(() => {});
}

export async function login() {
  if (!isGoogleConfigured()) throw new Error('Configure o ID do cliente OAuth do Google para conectar o Drive.');
  if (!navigator.onLine) throw new Error('Conecte-se à internet para acessar o Google Drive.');
  if (!globalThis.google?.accounts?.oauth2) {
    initAuth();
    await scriptReady;
    throw new Error('O login do Google está pronto. Toque em Conectar novamente.');
  }
  const oauth = google.accounts.oauth2;
  const response = await new Promise((resolve, reject) => {
    oauth.initTokenClient({
      client_id: CLIENT_ID, scope: `${DRIVE_SCOPE} openid email`, include_granted_scopes: false,
      callback: result => result.error ? reject(new Error('O Google recusou a autorização.')) : resolve(result),
      error_callback: () => reject(new Error('A janela do Google foi fechada ou bloqueada.')),
    }).requestAccessToken({ prompt: 'select_account' });
  });
  if (!oauth.hasGrantedAllScopes(response, DRIVE_SCOPE)) {
    throw new Error('Autorize o Google Drive e a identificação da conta para sincronizar.');
  }
  const identity = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${response.access_token}` }, cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  if (!identity.ok) throw new Error('Não foi possível identificar a conta Google.');
  const { sub, email } = await identity.json();
  if (!sub) throw new Error('Identificação da conta Google ausente.');
  await db.transaction('rw', db.syncMeta, async () => {
    const linked = await db.syncMeta.get('googleAccount');
    if (linked && linked.value !== sub) throw new Error('Os dados deste dispositivo estão vinculados a outra conta Google.');
    await db.syncMeta.put({ key: 'googleAccount', value: sub });
  });
  session = { token: response.access_token, email, expiresAt: Date.now() + Number(response.expires_in) * 1000 - 30000 };
  window.dispatchEvent(new Event('mj-auth-change'));
}

export function logout() {
  session = undefined;
  window.dispatchEvent(new Event('mj-auth-change'));
}
