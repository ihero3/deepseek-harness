/**
 * Fork brand wiring guard.
 *
 * Upstream merges have silently reverted this artwork before, and the overrides live in a
 * fork-owned module rather than beside the upstream values they replace, so assert the paths where
 * the packaging pipeline reads them.
 */

import { SHIPPED_LOCALE_IDS } from '../../../scripts/shipped-locales.ts'
import type { DesktopElectronBuilderConfig } from '../electron-builder.config.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const FORK_ASSETS = ['icon.png', 'icon.svg', 'icon-macos.png', 'icon-macos.svg', 'icon-windows.png', 'icon-windows.svg', 'tray-windows.ico', 'uninstaller-sidebar.png']

/** Absolute path of one committed fork artwork file. */
function forkAsset(name: string): string {
  return fileURLToPath(new URL(`../resources-fork/${name}`, import.meta.url))
}

/** Fork-owned packaging overrides import path, asserted directly to catch upstream moves. */
const FORK_PACKAGING_PATH = fileURLToPath(new URL('../scripts/fork-packaging.mjs', import.meta.url))

/**
 * Create the fork-applied configuration for the current host platform.
 * applyForkPackagingDelta is wired into createElectronBuilderConfig, so one call exercises both.
 */
async function packagedConfig(target: 'darwin' | 'win32'): Promise<DesktopElectronBuilderConfig> {
  const { createElectronBuilderConfig } = await import('../scripts/electron-builder-config.mjs')
  const env = {
    DSH_DESKTOP_APP_ID: 'com.example.fork',
    // Upstream requires a mandatory-update policy for every signed release channel; an unsigned
    // macOS build skips it, a Windows one still resolves it, so the fixture carries a valid one.
    DSH_DESKTOP_MANDATORY_UPDATE_TEST_ORIGIN: 'https://policy.example.com',
    DSH_DESKTOP_MANDATORY_UPDATE_CONFIG: JSON.stringify({ allowedAuthOrigins: ['https://login.example.com'] }),
    DSH_DESKTOP_TARGET_PLATFORM: target,
    DSH_DESKTOP_UNSIGNED: '1',
  }
  return createElectronBuilderConfig(env, target, target === 'darwin' ? process.arch : 'x64')
}

describe('fork brand resources', () => {
  it('ships every artwork file the fork packaging paths name', () => {
    for (const name of FORK_ASSETS) expect(existsSync(forkAsset(name)), name).toBe(true)
  })

  it('applies fork-packaging overrides into the upstream config factory', () => {
    // The fork-packaging module must be imported into electron-builder-config.mjs for
    // applyForkPackagingDelta to run; upstream merges that silently remove the import break this.
    expect(existsSync(FORK_PACKAGING_PATH)).toBe(true)
  })

  it('carries the fork product name in the packaged config', async () => {
    for (const target of ['darwin', 'win32'] as const) {
      const config = await packagedConfig(target)
      expect(config.productName).toBe('Deepseek Harness for Threevideo')
    }
  })

  it('reads the mac icon from the fork artwork when building for darwin', async () => {
    const config = await packagedConfig('darwin')
    expect(config.mac.icon).toBe(forkAsset('icon-macos.png'))
  })

  it('reads the windows icon + tray ICO from fork artwork when building for win32', async () => {
    const config = await packagedConfig('win32')
    expect(config.win.icon).toBe(forkAsset('icon-windows.png'))
    const tray = config.extraResources.find(res => res.to === 'tray.ico')
    expect(tray?.from).toBe(forkAsset('tray-windows.ico'))
    const appIcon = config.extraResources.find(res => res.to === 'icon.png')
    expect(appIcon?.from).toBe(forkAsset('icon-windows.png'))
  })

  it('keeps the fork localization bundle in mac.extendInfo', async () => {
    const config = await packagedConfig('darwin')
    const locales: readonly string[] = config.mac.extendInfo.CFBundleLocalizations
    // Follow upstream's shipped locale list...
    expect(locales).toEqual(SHIPPED_LOCALE_IDS.map(id => id === 'zh' ? 'zh_CN' : id))
    // ...and keep the fork's own guarantee that its two product locales stay declared.
    expect(locales).toEqual(expect.arrayContaining(['en', 'zh_CN']))
  })
})

describe('fork artwork matches the mark the client draws', () => {
  /** PNG IHDR: width / height live at byte 16..24. */
  function pngEdge(bytes: Buffer): { width: number; height: number } {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
  }

  it('ships square 1024 app icon bitmaps (window icon, packaged icon.png, mac bundle)', () => {
    for (const name of ['icon.png', 'icon-windows.png', 'icon-macos.png']) {
      const bytes = readFileSync(forkAsset(name))
      expect(pngEdge(bytes), name).toEqual({ width: 1024, height: 1024 })
    }
  })

  it('packs the tray ICO with every Windows display scale', () => {
    // The tray is drawn at 16 logical px; Windows picks the bitmap by scale, so a single 16 px
    // bitmap would look blurry on a 150 % / 200 % display. Regenerate with render:fork-icons.
    const bytes = readFileSync(forkAsset('tray-windows.ico'))
    expect(bytes.readUInt16LE(0)).toBe(0)
    expect(bytes.readUInt16LE(2)).toBe(1)
    const count = bytes.readUInt16LE(4)
    const sizes = Array.from({ length: count }, (_, index) => bytes.readUInt8(6 + 16 * index))
    expect(sizes).toEqual([16, 20, 24, 32, 40, 48, 64])
  })

  it('keeps the vector source in sync with the flat mark (dark tile + three bars + play triangle)', () => {
    // Guards the render source itself: a merge that restores the old auto-traced "3" artwork would
    // otherwise only show up as a wrong taskbar / tray icon on a real machine.
    const svg = readFileSync(forkAsset('icon-windows.svg'), 'utf8')
    expect(svg).toContain('fill="#31363D"')
    expect(svg).toContain('fill="#2F6FED"')
    expect(svg).not.toContain('<image')
  })

  it('ships installer banner bitmaps at the size pages.nsh stretches them to', () => {
    // The welcome/progress banner used to show the old "3" mark and a "Threerouter" wordmark.
    // Regenerate with render:fork-brand; the installer loads brand{,-2x}{,-dark}.bmp converted
    // from these PNGs, so a wrong edge length would stretch or clip on real Windows displays.
    for (const [name, width, height] of [
      ['brand.png', 600, 196],
      ['brand-2x.png', 1200, 392],
      ['brand-dark.png', 600, 196],
      ['brand-dark-2x.png', 1200, 392],
    ] as const) {
      expect(pngEdge(readFileSync(forkAsset(name))), name).toEqual({ width, height })
    }
  })

  it('renders the installer banner from the shared product name + fish + flat mark truths', () => {
    // Guards the render source: a merge that hardcodes a "Threerouter" wordmark, or restores the
    // old auto-traced "3" into the banner, would only show up in the installer on a real machine.
    const script = readFileSync(new URL('../scripts/render-fork-brand.mjs', import.meta.url), 'utf8')
    expect(script).toContain("import { FORK_PRODUCT_NAME } from './fork-packaging.mjs'")
    expect(script).toContain('FISH_LOGO_PATH')
    expect(script).toContain('icon-windows.svg')
  })

  it('ships a 164x314 uninstaller sidebar bitmap', () => {
    // NSIS stretches this onto the uninstall welcome page; a wrong edge length clips or blurs.
    expect(pngEdge(readFileSync(forkAsset('uninstaller-sidebar.png')))).toEqual({ width: 164, height: 314 })
  })

  it('renders the uninstaller sidebar from the same truths as the installer banner', () => {
    // The uninstall welcome page used to show the traced "3" and "Threerouter" wordmark long after
    // the install banner was fixed. Both banners must share one render source so they cannot drift.
    const script = readFileSync(new URL('../scripts/render-fork-brand.mjs', import.meta.url), 'utf8')
    expect(script).toContain('function sidebarSvg')
    expect(script).toContain('uninstaller-sidebar.png')
    expect(script).toContain('sidebarWordmarkLines()')
    // The wordmark must come from the shared product name, never a hardcoded string.
    expect(script.match(/sidebarWordmarkLines\(\)\s*\{[^}]*FORK_PRODUCT_NAME/s)).not.toBeNull()
  })
})
