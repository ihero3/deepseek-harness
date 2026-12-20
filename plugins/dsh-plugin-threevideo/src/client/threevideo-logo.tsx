/**
 * Threevideo brand logo components for the sidebar brand slots.
 *
 * The sidebar slots mark and name separately, so `ThreevideoIcon` fills
 * `sidebar.brand.mark` (expanded brand row and collapsed rail) and
 * `ThreevideoWordmark` fills `sidebar.brand.name` with the lettering alone.
 */

import type { IconProps } from '@deepseek-ai/dsh-client-ui-primitives'

/**
 * Brand mark: the Three Video tile (dark rounded square, three white bars and a
 * blue play triangle), used by both the expanded sidebar brand row and the
 * collapsed rail.
 *
 * Drawn inline from the same 24-unit geometry as the image-video workbench
 * entry icon, so the host brand and the plugin entry read as one product.
 * @param props - owner geometry for the mark.
 * @returns the brand mark graphic.
 */
export function ThreevideoIcon({ size = 24, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className === undefined ? 'trBrandMark' : `trBrandMark ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="24" height="24" rx="5.6" fill="#31363D" />
      <rect x="6.4" y="4.4" width="7.6" height="2.6" rx="1.3" fill="#FFFFFF" />
      <rect x="6.4" y="9.7" width="7.6" height="2.6" rx="1.3" fill="#FFFFFF" />
      <rect x="6.4" y="15" width="7.6" height="2.6" rx="1.3" fill="#FFFFFF" />
      <path d="M16.8 7.4 22 12l-5.2 4.6z" fill="#2F6FED" />
    </svg>
  )
}

/**
 * Brand name artwork for the expanded brand row: "Threevideo" lettering with
 * its small "HARNESS" caption trailing on the same baseline, without the icon
 * mark the mark slot carries. The single baseline keeps the pair inside the
 * 132-unit row the sidebar brand area reserves; a second line would overlap
 * because the caption's cap height exceeds the lettering's descender space.
 */
export function ThreevideoWordmark({ size = 24, className }: IconProps) {
  const wordmarkHeight = size
  const wordmarkWidth = (wordmarkHeight * 132) / 24
  return (
    <svg
      width={wordmarkWidth}
      height={wordmarkHeight}
      className={className}
      viewBox="0 0 132 24"
      fill="none"
      aria-hidden="true"
    >
      {/* "Threevideo" lettering */}
      <text
        x="0"
        y="17"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="12"
        fontWeight="600"
        fill="currentColor"
        letterSpacing="0.3"
      >
        Threevideo
      </text>
      <text
        x="81"
        y="17"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="6.5"
        fontWeight="400"
        fill="currentColor"
        letterSpacing="1.5"
        opacity="0.65"
      >
        HARNESS
      </text>
    </svg>
  )
}
