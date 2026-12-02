import crypto from 'node:crypto';

let cachedKey = null;

function getEncryptionKey() {
  if (cachedKey) return cachedKey;
  const raw = process.env.STEADPAGE_ENCRYPTION_KEY || '';
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    cachedKey = Buffer.from(raw, 'hex');
    return cachedKey;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('STEADPAGE_ENCRYPTION_KEY must be a 64-character hex string in production.');
  }
  // Ephemeral fallback only for local development when env var is unset
  cachedKey = crypto.createHash('sha256').update('steadpage-dev-local-only-key').digest();
  return cachedKey;
}

export function encryptText(plaintext) {
  const text = String(plaintext || '');
  if (!text) return { ciphertext: '', iv: '', tag: '' };
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64')
  };
}

export function decryptText(ciphertext, ivB64, tagB64) {
  if (!ciphertext || !ivB64 || !tagB64) return '';
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}
