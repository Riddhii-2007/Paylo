import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('Verify 9: CI deploy workflow configuration', () => {
  it('deploy.yml uses node-version 22 and runs npm run lint before npm test', () => {
    const yml = readFileSync(resolve(process.cwd(), '.github/workflows/deploy.yml'), 'utf8')
    expect(yml).toMatch(/node-version:\s*22/)
    const lintIdx = yml.indexOf('npm run lint')
    const testIdx = yml.indexOf('npm test')
    expect(lintIdx).toBeGreaterThan(-1)
    expect(testIdx).toBeGreaterThan(-1)
    expect(lintIdx).toBeLessThan(testIdx)
  })
})
