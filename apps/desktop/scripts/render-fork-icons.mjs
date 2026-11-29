/**
 * Render the fork's committed icon artwork from the flat Threevideo mark.
 *
 * `resources-fork/*.svg` is the single source: the packaged app icon (`icon.png`, installed as
 * `process.resourcesPath/icon.png`), the Windows window icon (`icon-windows.png`, also the
 * electron-builder `win.icon`), the macOS bundle icon, and the Windows tray ICO all rasterize from
 * it. Before this script the fork shipped an auto-traced bitmap of the old "3" logo, which no longer
 * matched the mark the client draws in its own sidebar.
 *
 * Every tray size is rasterized from the vector instead of downscaling one bitmap, so edges stay
 * crisp at each Windows display scale.
 *
 * Usage: `pnpm run render:fork-icons` in `apps/desktop`.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

/** Bitmap edge lengths bundled in the tray icon: 16 px at 100 % through 400 % display scale. */
export const TRAY_ICON_SIZES = [16, 20, 24, 32, 40, 48, 64]

/** Vector source shared by every rendered bitmap. */
const SOURCE = fileURLToPath(new URL('../resources-fork/icon-windows.svg', import.meta.url))

/** Committed bitmaps and the edge length each one is rendered at. */
const PNG_TARGETS = [
  { name: 'icon.png', size: 1024 },
  { name: 'icon-windows.png', size: 1024 },
  { name: 'icon-macos.png', size: 1024 },
 ]

/** Committed Windows tray icon. */
const TRAY_ICON = fileURLToPath(new URL('../resources-fork/tray-windows.ico', import.meta.url))

/** Coordinate space of the vector source; sharp's SVG density is scaled against it. */
const SOURCE_EDGE = 1024
const SOURCE_DENSITY = 72
const ICON_DIRECTORY_BYTES = 6
const ICON_ENTRY_BYTES = 16

/** One bitmap of an icon file. */
/**
 * Pack PNG bitmaps into one ICO file.
 * @param entries - Bitmaps in ascending size; each PNG must be square with the declared edge.
 * @returns the ICO bytes.
 */
export function packIco(entries) {
  const header = Buffer.alloc(ICON_DIRECTORY_BYTES + ICON_ENTRY_BYTES * entries.length)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(entries.length, 4)
  let offset = header.length
  entries.forEach((entry, index) => {
    const at = ICON_DIRECTORY_BYTES + ICON_ENTRY_BYTES * index
    // 256 px is encoded as 0 in the directory; every bundled size stays below that.
    header.writeUInt8(entry.size >= 256 ? 0 : entry.size, at)
    header.writeUInt8(entry.size >= 256 ? 0 : entry.size, at + 1)
    header.writeUInt8(0, at + 2)
    header.writeUInt8(0, at + 3)
    header.writeUInt16LE(1, at + 4)
    header.writeUInt16LE(32, at + 6)
    header.writeUInt32LE(entry.png.length, at + 8)
    header.writeUInt32LE(offset, at + 12)
    offset += entry.png.length
  })
  return Buffer.concat([header, ...entries.map(entry => entry.png)])
}

/**
 * Rasterize the vector source at one edge length.
 * @param source - SVG bytes.
 * @param size - Square edge in pixels.
 * @returns the PNG bytes.
 */
async function renderPng(source, size) {
  return sharp(source, { density: SOURCE_DENSITY * (size / SOURCE_EDGE) })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer()
}

const source = await readFile(SOURCE)
for (const target of PNG_TARGETS) {
  const png = await renderPng(source, target.size)
  await writeFile(new URL(`../resources-fork/${target.name}`, import.meta.url), png)
  console.log(`rendered ${target.name} ${target.size}px ${png.length}B`)
}

const trayEntries = []
for (const size of TRAY_ICON_SIZES) trayEntries.push({ size, png: await renderPng(source, size) })
const ico = packIco(trayEntries)
await writeFile(TRAY_ICON, ico)
console.log(`rendered tray-windows.ico ${TRAY_ICON_SIZES.join('/')} ${ico.length}B`)
