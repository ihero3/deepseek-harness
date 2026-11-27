/** Build and launch the unpackaged Electron shell against the current workspace. */

import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { DESKTOP_HOST_PROTOCOL_VERSION } from '../src/host-protocol.ts'
import type { DesktopRelease } from '../src/release.ts'
import { developmentRuntimeDirectory, resolveDesktopBuildTarget } from './desktop-build-paths.mjs'
import type { DesktopUpdateTargetName } from './package-target.ts'
import { prepareDevelopmentProject } from './development-project.ts'
import { prepareDevelopmentApp } from './development-app.ts'
import { preparePrimaryRuntime } from './prepare-primary-runtime.ts'
import { PRIVATE_PLUGIN_NAMES, privatePluginRoots, resolvePrivatePluginDir } from '../src/plugin-directories.ts'

const APP_ROOT = resolve(import.meta.dirname, '..')
const REPOSITORY_ROOT = resolve(APP_ROOT, '..', '..')
const BUILD_ROOT = join(APP_ROOT, '.desktop-build')
const DEVELOPMENT_ROOT = join(BUILD_ROOT, 'development')

interface PackageManifest {
  readonly version?: string
}

function packageVersion(path: string, subject: string): string {
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as PackageManifest
  if (typeof manifest.version !== 'string') throw new Error(`desktop development: ${subject} has no version`)
  return manifest.version
}

function debugPort(name: string, fallback: number): number {
  const value = process.env[name]
  if (value === undefined || value === '') return fallback
  const port = Number(value)
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`desktop development: ${name} must be an integer from 1 through 65535`)
  }
  return port
}

async function run(command: string, args: readonly string[], cwd: string, environment = process.env): Promise<void> {
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn(command, args, { cwd, env: environment, stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (code === 0) resolvePromise()
      else reject(new Error(`desktop development: ${args.join(' ')} exited with ${String(code ?? signal)}`))
    })
  })
}

async function runPackageScript(script: string, cwd: string): Promise<void> {
  const packageManager = process.env.npm_execpath
  if (packageManager === undefined || packageManager === '') {
    throw new Error('desktop development: invoke this launcher through pnpm run dev:desktop or start:desktop')
  }
  await run(process.execPath, [packageManager, 'run', script], cwd)
}

/** One build step of a development launch and the inputs that decide whether it is still current. */
interface DevelopmentBuild {
  readonly label: string
  readonly script: string
  readonly cwd: string
  readonly directories: readonly string[]
  readonly files: readonly string[]
  /** Key output of this step: a fresh stamp cannot excuse a missing artifact. */
  readonly required: readonly string[]
}

/** Source fingerprint: newest input mtime plus input count, so deletions also invalidate. */
interface SourceFingerprint {
  readonly newest: number
  readonly files: number
}

/** Build outputs, dependency trees, and caches are never inputs. */
const GENERATED_DIRECTORIES = new Set(['node_modules', '.git', 'lib', 'dist', '.desktop-build', 'coverage', '.turbo', 'tmp', '.cache'])
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.mjs', '.js', '.jsx', '.json', '.css', '.html', '.svg', '.png', '.webp', '.woff2', '.yml', '.yaml'])

function collectSourceFingerprint(path: string, state: { newest: number; files: number }): void {
  if (!existsSync(path)) return
  const info = statSync(path)
  if (info.isDirectory()) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      // 点目录都是工具链或测试残留（.git/.turbo/.screenshots 等），永远不是构建输入
      if (entry.isDirectory() && (entry.name.startsWith('.') || GENERATED_DIRECTORIES.has(entry.name))) continue
      collectSourceFingerprint(join(path, entry.name), state)
    }
    return
  }
  if (!SOURCE_EXTENSIONS.has(extname(path))) return
  state.files += 1
  state.newest = Math.max(state.newest, info.mtimeMs)
}

function fingerprintBuild(build: DevelopmentBuild): SourceFingerprint {
  const state = { newest: 0, files: 0 }
  for (const file of build.files) collectSourceFingerprint(file, state)
  for (const directory of build.directories) collectSourceFingerprint(directory, state)
  return state
}

function developmentBuilds(): readonly DevelopmentBuild[] {
  const pluginDirectories = privatePluginRoots(REPOSITORY_ROOT)
    .flatMap(root => PRIVATE_PLUGIN_NAMES.map(name => resolvePrivatePluginDir(name, [root])))
    .filter((directory): directory is string => directory !== undefined)
  return [
    {
      label: 'artifacts',
      script: 'build:artifacts',
      cwd: REPOSITORY_ROOT,
      directories: ['apps', 'packages', 'native', 'scripts'].map(directory => join(REPOSITORY_ROOT, directory)),
      files: ['package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', 'tsconfig.json', '.npmrc'].map(file => join(REPOSITORY_ROOT, file)),
      required: [join(REPOSITORY_ROOT, 'apps', 'desktop-host', 'lib', 'index.js')],
    },
    // Private product plugin bundles live outside the root build, exactly as in the packaging
    // build, so a pull that only touches plugins/ would otherwise launch against stale lib/.
    {
      label: 'plugins',
      script: 'build:plugins',
      cwd: REPOSITORY_ROOT,
      directories: pluginDirectories,
      files: [],
      required: [],
    },
    {
      label: 'desktop',
      script: 'build',
      cwd: APP_ROOT,
      directories: [join(APP_ROOT, 'src'), join(APP_ROOT, 'scripts')],
      files: ['package.json', 'tsconfig.json', 'tsdown.config.ts'].map(file => join(APP_ROOT, file)),
      required: [join(APP_ROOT, 'lib', 'main.js')],
    },
  ]
}

function readBuildStamps(path: string): Record<string, SourceFingerprint> {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Record<string, SourceFingerprint>
  } catch {
    return {}
  }
}

/**
 * Rebuild only the steps whose inputs changed since the last successful build.
 *
 * A full `pnpm run dev:desktop` used to recompile every package, rebundle every plugin, and
 * rebundle the shell even when nothing had changed. The stamp records the inputs of each step
 * right before it ran, so an unchanged workspace boots in seconds instead of minutes.
 * @param force - Rebuild every step regardless of timestamps.
 */
async function buildChanged(force: boolean): Promise<void> {
  const stampPath = join(DEVELOPMENT_ROOT, 'build-stamp.json')
  const stamps = readBuildStamps(stampPath)
  let rebuilt = false
  for (const build of developmentBuilds()) {
    const fingerprint = fingerprintBuild(build)
    const stamp = stamps[build.label]
    const unchanged = !force && stamp !== undefined && stamp.files === fingerprint.files
      && fingerprint.newest <= stamp.newest && build.required.every(path => existsSync(path))
    // 后续步骤会把前面步骤的 lib/ 打进去，上游重建过就必须跟着重打
    if (unchanged && !rebuilt) {
      console.log(`desktop development: ${build.label} inputs unchanged, skipping build`)
      continue
    }
    await runPackageScript(build.script, build.cwd)
    stamps[build.label] = fingerprint
    mkdirSync(DEVELOPMENT_ROOT, { recursive: true })
    writeFileSync(stampPath, `${JSON.stringify(stamps, undefined, 2)}\n`)
    rebuilt = true
  }
}

async function launchElectron(): Promise<void> {
  const require = createRequire(import.meta.url)
  const electron: unknown = require('electron')
  if (typeof electron !== 'string') throw new Error('desktop development: electron executable is unavailable')
  const mainPort = debugPort('DSH_DESKTOP_MAIN_INSPECT_PORT', 9229)
  const rendererPort = debugPort('DSH_DESKTOP_RENDERER_DEBUG_PORT', 9222)
  const hostPort = debugPort('DSH_DESKTOP_HOST_INSPECT_PORT', 9230)
  const home = resolve(process.env.DSH_HOME ?? join(DEVELOPMENT_ROOT, 'home'))
  const userData = resolve(process.env.DSH_DESKTOP_USER_DATA_DIR ?? join(DEVELOPMENT_ROOT, 'electron-user-data'))
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    DSH_DESKTOP_DEV_MODE: '1',
    DSH_HOME: home,
    DSH_DESKTOP_PRIMARY_RUNTIME_DIR: process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR ?? developmentRuntimeDirectory(),
    DSH_DESKTOP_DSH_DIR: process.env.DSH_DESKTOP_DSH_DIR ?? join(DEVELOPMENT_ROOT, 'project'),
    DSH_DESKTOP_HOST_INSPECT_PORT: String(hostPort),
    DSH_DESKTOP_OPEN_DEVTOOLS: process.env.DSH_DESKTOP_OPEN_DEVTOOLS ?? '1',
    ELECTRON_ENABLE_LOGGING: process.env.ELECTRON_ENABLE_LOGGING ?? '1',
  }
  console.log(`desktop development: DSH_HOME=${home}`)
  console.log(`desktop development: userData=${userData}`)
  console.log(`desktop development: inspectors main=${String(mainPort)}, renderer=${String(rendererPort)}, host=${String(hostPort)}`)
  if (process.platform === 'darwin') {
    const executable = prepareDevelopmentApp({ electron, appRoot: APP_ROOT, directory: DEVELOPMENT_ROOT, home, userData,
      mainPort, rendererPort, hostPort, openDevtools: environment.DSH_DESKTOP_OPEN_DEVTOOLS! })
    await run(executable, [], APP_ROOT, environment)
    return
  }
  await run(electron, [
    `--inspect=127.0.0.1:${String(mainPort)}`,
    `--remote-debugging-port=${String(rendererPort)}`,
    `--user-data-dir=${userData}`,
    APP_ROOT,
  ], APP_ROOT, environment)
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'skip-build': { type: 'boolean', default: false },
      'force-build': { type: 'boolean', default: false },
    },
  })
  if (!values['skip-build']) await buildChanged(values['force-build'])
  for (const path of [
    join(APP_ROOT, 'lib', 'main.js'),
    join(REPOSITORY_ROOT, 'apps', 'desktop-host', 'lib', 'index.js'),
  ]) {
    if (!existsSync(path)) throw new Error(`desktop development: missing built artifact ${path}`)
  }
  const version = packageVersion(join(APP_ROOT, 'package.json'), 'desktop package')
  const pnpmVersion = packageVersion(join(APP_ROOT, 'node_modules', 'pnpm', 'package.json'), 'pnpm package')
  const release: DesktopRelease = {
    schemaVersion: 1,
    version,
    hostProtocolVersion: DESKTOP_HOST_PROTOCOL_VERSION,
    nodeVersion: execFileSync(createRequire(import.meta.url)('electron') as string, ['-p', 'process.versions.node'],
      { encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).trim(),
    pnpmVersion,
  }
  prepareDevelopmentProject({
    projectDir: join(DEVELOPMENT_ROOT, 'project'),
    cliDir: join(REPOSITORY_ROOT, 'apps', 'cli'),
    hostDir: join(REPOSITORY_ROOT, 'apps', 'desktop-host'),
    repositoryRoot: REPOSITORY_ROOT,
    dependencyDir: join(REPOSITORY_ROOT, 'node_modules', '.pnpm', 'node_modules'),
    release,
    // A development launch prepares an updater-target runtime; a Linux artifact has no update feed (fork R04).
    target: resolveDesktopBuildTarget() as DesktopUpdateTargetName,
  })
  await preparePrimaryRuntime()
  await launchElectron()
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
