import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { decryptByAes, decryptByRsa, encryptByAes, encryptByRsa } from '../../src/core/encrypt.ts'

const VECTORS_PATH = resolve(import.meta.dirname, '../../../walnut-backend-go/test/cryptointerop/vectors.json')

interface AesVector {
  keyBits: number
  key: string
  plaintext: string
  ciphertext: string
}

interface RsaVector {
  plaintext: string
  ciphertext: string
}

interface Vectors {
  privateKey: string
  publicKey: string
  keyBits: number
  aes: AesVector[]
  rsa: RsaVector[]
}

const vectors: Vectors = JSON.parse(readFileSync(VECTORS_PATH, 'utf-8')) as Vectors

describe('加解密互通（向量源：walnut-backend-go/test/cryptointerop/vectors.json，Python 生成、Go 已验证）', () => {
  it('向量文件存在且规模符合预期', () => {
    expect(vectors.keyBits).toBe(1024)
    expect(vectors.aes.length).toBe(21)
    expect(vectors.rsa.length).toBe(5)
  })

  it('AES/ECB/PKCS7：密文与 Python 逐字节相同（确定性算法，最强判据）', () => {
    for (const vector of vectors.aes) {
      expect(encryptByAes(vector.plaintext, vector.key)).toBe(vector.ciphertext)
    }
  })

  it('AES 解密还原明文', () => {
    for (const vector of vectors.aes) {
      expect(decryptByAes(vector.ciphertext, vector.key)).toBe(vector.plaintext)
    }
  })

  it('RSA/PKCS1v15：私钥解开 Python 生成的密文（含空块与跨段长文）', () => {
    for (const vector of vectors.rsa) {
      expect(decryptByRsa(vector.ciphertext, vectors.privateKey)).toBe(vector.plaintext)
    }
  })

  it('RSA 加密→解密往返（分段拼接语义）', () => {
    for (const vector of vectors.rsa) {
      const encrypted = encryptByRsa(vector.plaintext, vectors.publicKey)
      expect(decryptByRsa(encrypted, vectors.privateKey)).toBe(vector.plaintext)
    }
  })

  it('Python 实测样本复现：AES 密文逐字节相同', () => {
    expect(encryptByAes('{"username":"admin","password":"admin123"}', '0123456789abcdef0123456789abcdef')).toBe(
      'iGNYBasAgzcEMEv//1PX/s1GwlSEEhxvgx/AmgJr7q/zJR8uAEXyWRueS5UQNl+7',
    )
  })
})
