// @vitest-environment jsdom
/**
 * The shared "updates available" state and the sidebar dot it lights.
 *
 * Store behaviour is environment-free; the dot test mounts the real icon with
 * the sidebar's runtime share, so it also pins that the cue stays inside the
 * icon without touching application state.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { allowAllAccess, contextMenuHook } from '@deepseek-ai/dsh-client-test-runtime'
import { PluginsPanelIcon } from '../src/client/PluginsPanelIcon.tsx'
import { publishAvailableUpdates, resetUpdateWatch, takeAnnouncement, updateWatch } from '../src/client/update-watch.ts'

afterEach(() => {
  cleanup()
  resetUpdateWatch()
})

const unread = (): never => { throw new Error('the icon must not read application state') }

function renderIcon() {
  return render(
    <PluginsPanelIcon
      size={18}
      active={false}
      usePanelInfo={unread}
      useSessions={unread}
      useSessionStatus={unread}
      useSessionRetainInfo={unread}
      useWorkspaces={unread}
      useContextMenu={contextMenuHook()}
      useResource={unread}
      {...allowAllAccess}
    />,
  )
}

describe('update watch store', () => {
  it('publishes a new set once and keeps an identical one quiet', () => {
    expect(updateWatch.getSnapshot()).toEqual({ available: [], seq: 0 })
    const update = { name: 'dsh-image-video', from: '1.0.3', to: '1.0.8' }
    publishAvailableUpdates([update])
    expect(updateWatch.getSnapshot()).toEqual({ available: [update], seq: 1 })
    publishAvailableUpdates([{ ...update }])
    expect(updateWatch.getSnapshot().seq).toBe(1)
    publishAvailableUpdates([{ ...update, to: '1.0.9' }])
    expect(updateWatch.getSnapshot()).toEqual({ available: [{ ...update, to: '1.0.9' }], seq: 2 })
    publishAvailableUpdates([])
    expect(updateWatch.getSnapshot()).toEqual({ available: [], seq: 3 })
  })

  it('notifies subscribers and stops after they unsubscribe', () => {
    let calls = 0
    const unsubscribe = updateWatch.subscribe(() => { calls += 1 })
    publishAvailableUpdates([{ name: 'a', from: '1.0.0', to: '1.0.1' }])
    expect(calls).toBe(1)
    unsubscribe()
    publishAvailableUpdates([])
    expect(calls).toBe(1)
  })

  it('announces each finding once per app run', () => {
    resetUpdateWatch()
    expect(takeAnnouncement(0)).toBe(false)
    publishAvailableUpdates([{ name: 'a', from: '1.0.0', to: '1.0.1' }])
    expect(takeAnnouncement(1)).toBe(true)
    expect(takeAnnouncement(1)).toBe(false)
    publishAvailableUpdates([{ name: 'b', from: '1.0.0', to: '1.0.1' }])
    expect(takeAnnouncement(2)).toBe(true)
  })
})

describe('sidebar update dot', () => {
  it('appears with an available update and clears when none remain', () => {
    const view = renderIcon()
    expect(view.container.querySelector('svg')).not.toBeNull()
    expect(view.container.querySelector('[data-plugin-update-dot]')).toBeNull()

    act(() => { publishAvailableUpdates([{ name: 'dsh-image-video', from: '1.0.3', to: '1.0.8' }]) })
    expect(view.container.querySelector('[data-plugin-update-dot]')).not.toBeNull()

    act(() => { publishAvailableUpdates([]) })
    expect(view.container.querySelector('[data-plugin-update-dot]')).toBeNull()
  })
})
