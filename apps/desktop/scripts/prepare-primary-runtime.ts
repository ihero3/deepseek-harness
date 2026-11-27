/** Desktop resource locations and signing-aware verification for the shared runtime builder. */

import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { preparePrimaryRuntime as preparePayload, smokePrimaryRuntime as smokePayload } from '../../../scripts/primary-runtime/prepare.ts'
import { parsePrimaryRuntime, workspaceDependencyPaths } from '../../../packages/skill/tool-workspace-dependencies/src/index.ts'
import { resolveDesktopBuildTarget, resolveDesktopTargetBuildPaths } from './desktop-build-paths.mjs'
import { scrubWindowsSigningEnvironment } from './windows-sign.mjs'

/**
 * Prepare Desktop resources for its selected packaging target.
 * @param options - Signed Windows packaging defers execution until its supervised signing stage.
 * @returns Resolves after preparation and, unless deferred, native-target execution checks.
 */
export async function preparePrimaryRuntime(options: { deferSmoke?: boolean } = {}): Promise<void> {
  const paths = resolveDesktopTargetBuildPaths()
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
  const stamp = join(paths.runtime, 'primary-runtime.smoke.json')
  const manifestPath = join(paths.runtime, 'primary-runtime', 'runtime.json')
  const payloadBefore = existsSync(manifestPath) ? stampMtime(manifestPath) : 0
  await preparePayload({ target: resolveDesktopBuildTarget(), output: paths.runtime, cache: paths.downloads, version })
  if (options.deferSmoke) return
  // 载荷被重新搬运过（清单文件被重写）说明上次的验证结论对不上这些文件，必须重跑
  if (existsSync(manifestPath) && stampMtime(manifestPath) !== payloadBefore) rmSync(stamp, { force: true })
  if (smokeStampMatches(join(paths.runtime, 'primary-runtime'), stamp)) return
  smokePrimaryRuntime(join(paths.runtime, 'primary-runtime'))
  writeFileSync(stamp, smokeFingerprint(join(paths.runtime, 'primary-runtime')))
}

/**
 * Verify Desktop's complete payload after preparation or platform signing.
 * @param root - Final payload directory, including any platform signatures.
 */
export function smokePrimaryRuntime(root: string): void {
  const manifest = parsePrimaryRuntime(JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8')))
  if (manifest.platform !== process.platform || manifest.arch !== process.arch) return
  if (Object.keys(manifest.pythonPackages).length === 0) throw new Error('primary runtime: missing Python distribution versions; prepare the payload before running its smoke checks.')
  const entries = workspaceDependencyPaths(root, manifest)
  if (entries.node === undefined || entries.pnpm === undefined) throw new Error('primary runtime: the Desktop payload must declare node and pnpm components.')
  smokePayload(root, scrubWindowsSigningEnvironment(process.env))
}

/** 文件修改时间，用来判断载荷是否被重新搬运。 */
function stampMtime(path: string): number {
  return statSync(path).mtimeMs
}

/** 载荷内容指纹：与构建锁一致，签名等原地改写不会更新它。 */
function smokeFingerprint(root: string): string {
  const manifest = parsePrimaryRuntime(JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8')))
  return JSON.stringify({
    platform: manifest.platform,
    arch: manifest.arch,
    payloadDigest: manifest.payloadDigest,
    python: manifest.python,
    node: manifest.node,
    pnpm: manifest.pnpm,
    pythonPackages: manifest.pythonPackages,
  })
}

/**
 * 开发启动时复用上一次的执行验证结论：同一份未改动的载荷已在本次机器上跑通过检查，
 * 每次启动重跑 Python 导入与 Office round trip 只会白等十几秒。打包与签名路径不走这里。
 */
function smokeStampMatches(root: string, stamp: string): boolean {
  if (!existsSync(stamp) || !existsSync(join(root, 'runtime.json'))) return false
  try {
    if (readFileSync(stamp, 'utf8') !== smokeFingerprint(root)) return false
    const manifest = parsePrimaryRuntime(JSON.parse(readFileSync(join(root, 'runtime.json'), 'utf8')))
    if (manifest.platform !== process.platform || manifest.arch !== process.arch) return false
    const entries = workspaceDependencyPaths(root, manifest)
    return existsSync(entries.python) && existsSync(entries.node ?? '') && existsSync(entries.pnpm ?? '')
  } catch {
    return false
  }
}

if (import.meta.main) await preparePrimaryRuntime()
