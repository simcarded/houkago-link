const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

async function hmac(message: string, secret: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

export async function createCheckInToken(id: string, reserveDate: string, endTime: string, secret: string): Promise<string> {
  const expiresAt = Date.parse(`${reserveDate}T${endTime}:00+09:00`);
  const message = `${id}.${expiresAt}`;
  return `${base64Url(encoder.encode(id))}.${expiresAt}.${base64Url(await hmac(message, secret))}`;
}

export async function verifyCheckInToken(token: string, secret: string): Promise<{ id: string; expiresAt: number } | null> {
  const [encodedId, expiry, signature, ...extra] = token.split('.');
  if (!encodedId || !expiry || !signature || extra.length || !/^\d+$/.test(expiry)) return null;
  try {
    const id = new TextDecoder().decode(fromBase64Url(encodedId));
    const expiresAt = Number(expiry);
    if (!/^res-[\w-]{1,80}$/.test(id) || !Number.isSafeInteger(expiresAt)) return null;
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('HMAC', key, fromBase64Url(signature), encoder.encode(`${id}.${expiresAt}`));
    return valid ? { id, expiresAt } : null;
  } catch {
    return null;
  }
}
