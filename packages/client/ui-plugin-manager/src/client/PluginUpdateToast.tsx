/**
 * One-time global toast for "N plugins can update", hosted outside the Plugins panel's lifetime.
 *
 * It is the proactive half of the update notice: the version checks run at
 * startup, so someone who never opens the Plugins page still learns that an
 * update exists. The reusable state lives in `update-watch.ts`; this component
 * only renders the first finding of an app run and remembers that it did.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useSyncExternalStore } from 'react'
import { Toast } from '@deepseek-ai/dsh-client-ui-primitives'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { takeAnnouncement, updateWatch } from './update-watch.ts'

/** What the toast's owner supplies: the navigation the action performs. */
export interface PluginUpdateToastFace {
  /** Open the Plugins panel, where each updatable package offers Update. */
  openPlugins: () => void
}

/** Render inputs bound from the plugin context and dictionary. */
export type PluginUpdateToastProps = InjectFace<PluginUpdateToastFace> & PropsLocale<'pluginManager'>

/**
 * Announce available plugin updates once per app run.
 * @param props - the navigation action and locale seat.
 * @returns the toast, or null when nothing is available or it was already shown.
 */
export function PluginUpdateToast({ openPlugins, t }: PluginUpdateToastProps): ReactNode {
  const { available, seq } = useSyncExternalStore(updateWatch.subscribe, updateWatch.getSnapshot)
  const [shown, setShown] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  useEffect(() => {
    if (dismissed || available.length === 0) return
    if (!takeAnnouncement(seq)) return
    setShown(true)
  }, [available.length, dismissed, seq])
  if (!shown || dismissed || available.length === 0) return null
  return (
    <Toast
      key={seq}
      text={t('updatesAvailable', { count: String(available.length) })}
      actions={[{
        label: t('versionsDetails'),
        onClick: () => {
          openPlugins()
          setDismissed(true)
        },
      }]}
      onDone={() => { setDismissed(true) }}
    />
  )
}
