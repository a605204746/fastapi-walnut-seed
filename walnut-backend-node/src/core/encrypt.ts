import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  privateDecrypt,
  publicEncrypt,
  randomInt,
  constants,
  type KeyObject,
} from 'node:crypto'

import { HttpStatus } from '../common/enums.ts'
import { ServiceException } from './exceptions.ts'

const RANDOM_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

export function randomString(length = 32): string {
  let out = ''
  for (let i = 0; i < length; i++) {
    out += RANDOM_ALPHABET[randomInt(RANDOM_ALPHABET.length)]
  }
  return out
}

// ==================== Base64 ====================
export function encryptByBase64(data: string): string {
  return Buffer.from(data, 'utf-8').toString('base64')
}

export function decryptByBase64(data: string): string {
  return Buffer.from(data, 'base64').toString('utf-8')
}

// ==================== 摘要 ====================
export function encryptByMd5(data: string): string {
  return createHash('md5').update(data, 'utf-8').digest('hex')
}

export function encryptBySha256(data: string): string {
  return createHash('sha256').update(data, 'utf-8').digest('hex')
}

// ==================== AES / ECB / PKCS5(PKCS7) ====================
function checkAesKey(password: string): Buffer {
  if (!password) throw new ServiceException('AES需要传入秘钥信息')
  if (password.length !== 16 && password.length !== 24 && password.length !== 32) {
    throw new ServiceException('AES秘钥长度要求为16位、24位、32位')
  }
  return Buffer.from(password, 'utf-8')
}

function aesAlgorithm(key: Buffer): string {
  return `aes-${key.length * 8}-ecb`
}

/** AES/ECB/PKCS5Padding 加密，输出 Base64（确定性算法，可与 Python 端密文逐字节一致）。 */
export function encryptByAes(data: string, password: string): string {
  const key = checkAesKey(password)
  const cipher = createCipheriv(aesAlgorithm(key), key, null)
  return Buffer.concat([cipher.update(Buffer.from(data, 'utf-8')), cipher.final()]).toString('base64')
}

/** AES/ECB/PKCS5Padding 解密，输入 Base64。 */
export function decryptByAes(data: string, password: string): string {
  const key = checkAesKey(password)
  const decipher = createDecipheriv(aesAlgorithm(key), key, null)
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf-8')
}

// ==================== RSA / PKCS1v15 ====================
function loadPublicKey(publicKeyB64: string): KeyObject {
  if (!publicKeyB64) throw new ServiceException('RSA需要传入公钥进行加密')
  return createPublicKey({ key: Buffer.from(publicKeyB64, 'base64'), format: 'der', type: 'spki' })
}

function loadPrivateKey(privateKeyB64: string): KeyObject {
  if (!privateKeyB64) throw new ServiceException('RSA需要传入私钥进行解密')
  return createPrivateKey({ key: Buffer.from(privateKeyB64, 'base64'), format: 'der', type: 'pkcs8' })
}

function rsaKeyBits(key: KeyObject): number {
  const detail = key.asymmetricKeyDetails
  if (!detail || typeof detail.modulusLength !== 'number') {
    throw new ServiceException('RSA密钥无效，无法获取密钥位数', HttpStatus.ERROR)
  }
  return detail.modulusLength
}

/** RSA/PKCS1v15 加密（公钥），输出 Base64。超长数据自动分段（加密块 key_size/8-11）。 */
export function encryptByRsa(data: string, publicKey: string): string {
  const pub = loadPublicKey(publicKey)
  const maxChunk = rsaKeyBits(pub) / 8 - 11
  const raw = Buffer.from(data, 'utf-8')
  const chunks: Buffer[] = []
  for (let i = 0; i < raw.length || (i === 0 && raw.length === 0); i += maxChunk) {
    chunks.push(raw.subarray(i, i + maxChunk))
  }
  const encrypted = Buffer.concat(
    chunks.map((chunk) => publicEncrypt({ key: pub, padding: constants.RSA_PKCS1_PADDING }, chunk)),
  )
  return encrypted.toString('base64')
}

/** RSA/PKCS1v15 解密（私钥），输入 Base64。超长数据自动分段（解密块 key_size/8）。 */
export function decryptByRsa(data: string, privateKey: string): string {
  const priv = loadPrivateKey(privateKey)
  const chunkSize = rsaKeyBits(priv) / 8
  const raw = Buffer.from(data, 'base64')
  const chunks: Buffer[] = []
  for (let i = 0; i < raw.length || (i === 0 && raw.length === 0); i += chunkSize) {
    chunks.push(raw.subarray(i, i + chunkSize))
  }
  const decrypted = Buffer.concat(
    chunks.map((chunk) => privateDecrypt({ key: priv, padding: constants.RSA_PKCS1_PADDING }, chunk)),
  )
  return decrypted.toString('utf-8')
}
