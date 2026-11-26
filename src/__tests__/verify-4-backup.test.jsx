import { describe, it, expect, beforeEach, beforeAll } from 'vitest'
import { detectBackupType, importEncryptedJson, exportEncryptedJson } from '../lib/backup'
import { db } from '../lib/db'

async function encryptPayload(jsonText, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), { name: 'PBKDF2' }, false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  )
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(jsonText))
  const encBytes = new Uint8Array(encrypted)
  const bundle = new Uint8Array(salt.length + iv.length + encBytes.length)
  bundle.set(salt, 0)
  bundle.set(iv, salt.length)
  bundle.set(encBytes, salt.length + iv.length)
  return { size: bundle.byteLength, arrayBuffer: async () => bundle.buffer }
}

describe('Verify 4: Backup detection and encrypted import errors', () => {
  beforeAll(async () => {
    if (!globalThis.crypto || !globalThis.crypto.subtle) {
      const { webcrypto } = await import('node:crypto')
      globalThis.crypto = webcrypto
    }
  })

  beforeEach(async () => {
    await db.settings.clear()
    await db.cycles.clear()
    await db.expenses.clear()
  })

  it('detectBackupType rejects versionless JSON instead of treating it as encrypted', async () => {
    const json = JSON.stringify({ expenses: [], cycles: [], note: 'padding > 28 bytes' })
    const file = {
      size: json.length,
      text: async () => json,
      arrayBuffer: async () => new TextEncoder().encode(json).buffer
    }
    await expect(detectBackupType(file)).rejects.toThrow('Missing backup version field')
  })

  it('detectBackupType rejects malformed JSON instead of treating it as encrypted', async () => {
    const badJson = '{ "version": 1, bad json content over 28 bytes }'
    const file = {
      size: badJson.length,
      text: async () => badJson,
      arrayBuffer: async () => new TextEncoder().encode(badJson).buffer
    }
    await expect(detectBackupType(file)).rejects.toThrow('Invalid JSON format')
  })

  it('importEncryptedJson throws "Incorrect password or corrupted file" only for decryption failure', async () => {
    await db.settings.put({ key: 'theme', value: 'dark' })
    const blob = await exportEncryptedJson('right-pass')
    const buf = await blob.arrayBuffer()
    const file = { size: buf.byteLength, arrayBuffer: async () => buf }

    await expect(importEncryptedJson(file, 'wrong-pass')).rejects.toThrow('Incorrect password or corrupted file')
  })

  it('importEncryptedJson exposes the real validation error when decrypted JSON is invalid', async () => {
    const invalidDatePayload = JSON.stringify({
      version: 1,
      settings: [],
      expenses: [{ amount: 500, categoryId: 'food', note: 'bad', date: '2026-02-30' }],
      cycles: []
    })
    const file = await encryptPayload(invalidDatePayload, 'secret-pass')

    await expect(importEncryptedJson(file, 'secret-pass')).rejects.toThrow('expenses[0].date is not a valid date')
  })
})
