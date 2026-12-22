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
