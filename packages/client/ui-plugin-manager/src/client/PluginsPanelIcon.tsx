/** The sidebar's Plugins entry icon; the sidebar owns the button, label, and selected state around it. */

import { useSyncExternalStore, type ReactNode } from 'react'
import { IconPluginPinwheelOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { updateWatch } from './update-watch.ts'

/**
 * Render the plugin glyph at the size the sidebar asks for.
 *
 * A small dot rides the icon while the startup version check (or a manual
 * refresh) knows of an installed package the registry has a newer version of.
 * The dot is decorative — the entry's label still reads "Plugins" — and clears
 * itself as soon as the update is installed.
 * @param props - the sidebar's icon share: the requested edge and whether the panel is selected.
 * @returns the icon element, with the update dot when one is available.
 */
export function PluginsPanelIcon({ size }: PropsRuntime<'sidebar.panellist'>): ReactNode {
  const hasUpdates = useSyncExternalStore(updateWatch.subscribe, () => updateWatch.getSnapshot().available.length > 0)
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <IconPluginPinwheelOutlineRegular size={size} />
      {hasUpdates
        ? (
          <span
            data-plugin-update-dot=""
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: 'var(--dsw-alias-state-error-primary)',
            }}
          />
        )
        : null}
    </span>
  )
}
