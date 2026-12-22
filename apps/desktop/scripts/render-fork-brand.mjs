/**
 * Render the installer welcome/progress banner from the fork's vector truths.
 *
 * `resources-fork/brand*.png` used to ship an auto-traced bitmap of the old "3" logo together
 * with the DeepSeek fish and a "Threerouter" wordmark, while the app icon, tray icon and client
 * sidebar had all moved to the flat Threevideo mark. This script is the single source for the
 * four banner bitmaps so the installer shows the same brand as the rest of the product.
 *
 * Inputs:
 *   - fish: `FISH_LOGO_PATH` in `packages/client/ui-primitives/src/FishLogo.tsx`
 *   - mark: `resources-fork/icon-windows.svg` (same vector as the app/tray icons)
 *   - wordmark: `FORK_PRODUCT_NAME` in `scripts/fork-packaging.mjs`
 *
 * The layout mirrors the previous artwork (600x196 / 1200x392, transparent background):
 *   top row  y 40-95  : fish + mark, centred
 *   bottom   y 127-156: wordmark, centred
 * Dark variant paints fish + wordmark white; light paints them near-black. The mark itself is
 * theme-invariant.
 *
 * The same truths also feed the vertical uninstaller sidebar (164x314, white background):
 *   logo row y 100-144: fish + mark, centred
 *   wordmark y 190-220 : two lines, centred
 * NSIS stretches this bitmap on the uninstall welcome page; the old art there still showed the
 * traced "3" and "Threerouter", so it is rendered here too instead of being hand-edited.
 *
 * Usage: `pnpm run render:fork-brand` in `apps/desktop`.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { FORK_PRODUCT_NAME } from './fork-packaging.mjs'

const OUTPUT_DIR = fileURLToPath(new URL('../resources-fork/', import.meta.url))

/** Committed banner targets and the geometry each one is rendered at (1x base 600x196). */
export const BRAND_TARGETS = Object.freeze([
  { name: 'brand.png', dark: false, scale: 1 },
  { name: 'brand-2x.png', dark: false, scale: 2 },
  { name: 'brand-dark.png', dark: true, scale: 1 },
  { name: 'brand-dark-2x.png', dark: true, scale: 2 },
])

const FISH_TRUTH = fileURLToPath(new URL('../../../packages/client/ui-primitives/src/FishLogo.tsx', import.meta.url))
const MARK_TRUTH = fileURLToPath(new URL('../resources-fork/icon-windows.svg', import.meta.url))

/** Extract the single fish path and its native viewBox constants from the TS truth. */
async function fishTruth() {
  const src = await readFile(FISH_TRUTH, 'utf8')
  const pathMatch = src.match(/export const FISH_LOGO_PATH = '([^']+)'/)
  const boxMatch = src.match(/export const FISH_LOGO_VIEWBOX = \{ width: ([\d.]+), height: ([\d.]+) \}/)
  if (!pathMatch || !boxMatch) throw new Error('FishLogo.tsx no longer exports FISH_LOGO_PATH / FISH_LOGO_VIEWBOX')
  return { d: pathMatch[1], width: Number(boxMatch[1]), height: Number(boxMatch[2]) }
}

/** Collect the rect/path elements that make up the Threevideo mark from its SVG truth. */
async function markPaths() {
  const src = await readFile(MARK_TRUTH, 'utf8')
  return [...src.matchAll(/<(rect|path)\b[^>]*\/>/g)].map(m => m[0]).join('\n')
}

/**
 * Build the banner SVG at 1x (600x196); `scale` only multiplies the rasterisation, the viewBox
 * stays fixed so both densities are pixel-identical apart from resolution.
 */
export async function bannerSvg(dark, fish, mark) {
  const fg = dark ? '#FFFFFF' : '#0E1115'
  // Geometry measured from the previous artwork; keep logo row and wordmark row in place.
  const fishX = 228, fishY = 43, fishW = 67, fishH = 49.3
  const markX = 316, markY = 40, markS = 55 / 1024
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="196" viewBox="0 0 600 196">
  <g transform="translate(${fishX} ${fishY}) scale(${fishW / fish.width} ${fishH / fish.height})">
    <path d="${fish.d}" fill="${fg}"/>
  </g>
  <g transform="translate(${markX} ${markY}) scale(${markS})">
    ${mark}
  </g>
  <text x="300" y="152" text-anchor="middle" fill="${fg}"
    font-family="Segoe UI, Arial, sans-serif" font-size="27" font-weight="400">${FORK_PRODUCT_NAME}</text>
</svg>`
}

/** Split the shared product name into the two centred lines the sidebar artwork uses. */
export function sidebarWordmarkLines() {
  const parts = FORK_PRODUCT_NAME.split(/\s+for\s+/i)
  return parts.length === 2 ? [parts[0], `for ${parts[1]}`] : [FORK_PRODUCT_NAME]
}

/**
 * Build the uninstaller sidebar SVG at 164x314. `prepare-windows-installer.ps1` flattens this
 * PNG onto white and converts it to the BMP NSIS draws on the uninstall welcome page.
 */
export function sidebarSvg(fish, mark) {
  const fg = '#0E1115'
  const [line1, line2] = sidebarWordmarkLines()
  // Keep the fish's native aspect ratio; the mark is square. Centre the row inside 164 px.
  const fishW = 48, fishH = fishW * fish.height / fish.width
  const markW = 44
  const rowW = fishW + 10 + markW
  const fishX = (164 - rowW) / 2, markX = fishX + fishW + 10
  const fishY = 104, markY = 101
  const markS = markW / 1024
  return `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314" viewBox="0 0 164 314">
  <rect width="164" height="314" fill="#FFFFFF"/>
  <g transform="translate(${fishX} ${fishY}) scale(${fishW / fish.width} ${fishH / fish.height})">
    <path d="${fish.d}" fill="${fg}"/>
  </g>
  <g transform="translate(${markX} ${markY}) scale(${markS})">
    ${mark}
  </g>
  <text x="82" y="190" text-anchor="middle" fill="${fg}"
    font-family="Segoe UI, Arial, sans-serif" font-size="15">${line1}</text>
  <text x="82" y="212" text-anchor="middle" fill="${fg}"
    font-family="Segoe UI, Arial, sans-serif" font-size="15">${line2}</text>
</svg>`
}

const fish = await fishTruth()
const mark = await markPaths()
for (const target of BRAND_TARGETS) {
  const svg = await bannerSvg(target.dark, fish, mark)
  const buf = await sharp(Buffer.from(svg))
    .resize(600 * target.scale, 196 * target.scale)
    .png()
    .toBuffer()
  await writeFile(new URL(`../resources-fork/${target.name}`, import.meta.url), buf)
  console.log(`rendered ${target.name} ${600 * target.scale}x${196 * target.scale} ${buf.length}B`)
}
{
  const buf = await sharp(Buffer.from(sidebarSvg(fish, mark))).png().toBuffer()
  await writeFile(new URL('../resources-fork/uninstaller-sidebar.png', import.meta.url), buf)
  console.log(`rendered uninstaller-sidebar.png 164x314 ${buf.length}B`)
}
