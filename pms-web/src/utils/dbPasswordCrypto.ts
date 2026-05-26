/**
 * 与后端 pkg/utils/crypto.go EncryptPassword 对齐：AES-GCM，nonce 12 字节，v1: + base64(nonce||ciphertext||tag)
 */

const VERSION_PREFIX = 'v1:'
const PLAIN_PREFIX = 'plain:'

function hexToBytes(hex: string): Uint8Array {
  const cleaned = hex.trim()
  if (cleaned.length % 2 !== 0) {
    throw new Error('invalid hex key length')
  }
  const out = new Uint8Array(cleaned.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16, 16)
  }
  return out
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

export function isEncryptedPassword(s: string): boolean {
  return s.startsWith(VERSION_PREFIX) || s.startsWith(PLAIN_PREFIX)
}

export async function encryptDbPassword(plaintext: string): Promise<string> {
  const keyHex = (import.meta.env.VITE_DB_PASSWORD_KEY as string | undefined)?.trim()
  if (!keyHex) {
    return PLAIN_PREFIX + plaintext
  }

  const rawKey = hexToBytes(keyHex)
  if (![16, 24, 32].includes(rawKey.length)) {
    throw new Error('VITE_DB_PASSWORD_KEY must decode to 16, 24, or 32 bytes')
  }

  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt'])

  const nonce = crypto.getRandomValues(new Uint8Array(12))
  const data = new TextEncoder().encode(plaintext)
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, data)

  const blob = new Uint8Array(nonce.length + cipherBuf.byteLength)
  blob.set(nonce, 0)
  blob.set(new Uint8Array(cipherBuf), nonce.length)

  return VERSION_PREFIX + arrayBufferToBase64(blob.buffer)
}
