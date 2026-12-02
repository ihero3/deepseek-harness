/**
 *「有插件可更新」的跨界面状态：侧栏入口红点、全局 toast、插件页横幅都读这一份。
 *
 * 版本检查仍由 {@link PluginManagerController} 发起（它已经握有 Host 的
 * `listVersions`、缓存与去重），这里只负责把结果广播给三处提示：
 *   - 侧栏「插件」图标的红点（{@link PluginsPanelIcon}）；
 *   - 一次性 toast（`shell.overlay` 里的 {@link PluginUpdateToast}）；
 *   - 插件页顶部横幅（{@link PluginManagerPage}）。
 *
 * 存的是**纯数据**，不持有 React 或 ctx：组件用 `useSyncExternalStore` 订阅。
 */

/** One installed package the registry offers a newer version of. */
export interface AvailableUpdate {
  /** Profile dependency name (the package to update). */
  readonly name: string
  /** Version running now. */
  readonly from: string
  /** Version an update would install. */
  readonly to: string
}

/** What every surface reads: the updates found so far, and a sequence telling announcements apart. */
export interface UpdateWatchSnapshot {
  /** Updatable packages with a newer installable version, in profile order. */
  readonly available: readonly AvailableUpdate[]
  /** Bumped on every real change, so a later finding can announce itself again. */
  readonly seq: number
}

let snapshot: UpdateWatchSnapshot = { available: [], seq: 0 }
const listeners = new Set<() => void>()

/** The shared store; pass its members straight to `useSyncExternalStore`. */
export const updateWatch = {
  /** @returns the current snapshot, stable until the next publish. */
  getSnapshot: (): UpdateWatchSnapshot => snapshot,
  /**
   * Subscribe to changes.
   * @param listener - called after each real change.
   * @returns the unsubscribe function.
   */
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
}

/**
 * Replace the available set. An unchanged set publishes nothing, so repeated
 * checks (page refresh, background pass) do not re-render or re-announce.
 * @param available - the updates the latest check found.
 */
export function publishAvailableUpdates(available: readonly AvailableUpdate[]): void {
  const current = snapshot.available
  const same = available.length === current.length
    && available.every((update, index) => update.name === current[index]?.name && update.to === current[index]?.to)
  if (same) return
  snapshot = { available, seq: snapshot.seq + 1 }
  for (const listener of [...listeners]) listener()
}

/** The sequence the overlay toast already announced, so each finding is announced once per app run. */
let announcedSeq = 0

/**
 * Whether this snapshot still needs its one-time announcement.
 * @param seq - the snapshot's sequence.
 * @returns true when no toast has announced it yet; marks it announced.
 */
export function takeAnnouncement(seq: number): boolean {
  if (seq <= announcedSeq) return false
  announcedSeq = seq
  return true
}

/** Test seam: forget the published set and the announcement mark. */
export function resetUpdateWatch(): void {
  snapshot = { available: [], seq: 0 }
  announcedSeq = 0
  for (const listener of [...listeners]) listener()
}
