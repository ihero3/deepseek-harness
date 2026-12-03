/**
 * 自有媒体 toolview：generate_video / generate_image 的 keyed
 * `tool.call.toolview` 注册。结果 meta（presentationMeta，UI-only）携带
 * localPath 时内嵌 <video>/<img> 播放器，媒体字节经插件侧 /outputs 只读路由
 * 从本地 outputs 目录加载；加载失败或 meta 缺失时回退文件行。已结算失败的
 * 调用显示失败原因，避免 keyed toolview 替换掉通用错误行后错误不可见。
 *
 * 卡片同时交代落地位置：文件行显示完整保存路径（家目录前缀显示为 `~`，复制与
 * 路径动作仍用绝对路径），并提供「复制路径 / 在文件夹中显示 / 用系统应用打开」，
 * 后两个动作经 Client Remote 交给宿主执行（见 path-actions.ts）；部署未挂载该
 * Remote 时退回聊天侧的 openFile。
 *
 * 上游类型（ClientContext）type-only import，构建后擦除，不进 client
 * bundle；toolview 的 props 用本地结构视图，避免引入 dsh-client-ui-tool
 * 类型入口的 augment 缺陷（见 MediaToolviewProps 注释）。
 *
 * @module dsh-plugin-threevideo/client/media-toolview
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
// 仅拉类型面（'tool.call.toolview' slot augment），不导入具名类型；配合
// client tsconfig 的 skipLibCheck：上游该入口的声明把上游构建时才合并进场的
// conversation slot augment 引为约束，单独纳入插件编译会在 node_modules 内部
// 报约束错误，而上游自家 tsconfig.base 也开 skipLibCheck。
import type {} from '@deepseek-ai/dsh-client-ui-tool/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots'
import { copyText } from './clipboard.ts'
import { displayPath, mediaViewFromBlock } from './media-toolview-model.ts'
import type { MediaPathAction, MediaPathActionRunner } from './path-actions.ts'
import { mediaPathAction } from './path-actions.ts'
import type { WorkbenchQuickAddRunner } from './workbench-bridge.ts'
import { workbenchQuickAdd } from './workbench-bridge.ts'

/**
 * 上游 ToolCallViewProps 的本地结构视图（组件仅消费其中几项）。`block` 收为
 * unknown，实际探测交给 mediaViewFromBlock 的 `in` 收窄；`pathAction` 由
 * {@link applyMediaToolviews} 注入，未注入时为 undefined。
 */
interface MediaToolviewProps {
  toolName: string
  block: unknown
  openFile: (path: string) => void
  pathAction?: MediaPathActionRunner | undefined
  /** 「发送到工作台 / 放入时间轴」（`T6-1`）；工作台没装时为 undefined，卡片不渲染这两个动作。 */
  quickAdd?: WorkbenchQuickAddRunner | undefined
  /** 宿主账号家目录；用于把保存路径显示成 `~/…`。 */
  home?: string | undefined
  /** Copy shared by the account overlay and this media card. */
  t: TranslateNS<'threevideo'>
}

/** 动作反馈的停留时长（毫秒）。 */
const NOTE_DURATION_MS = 2400

/**
 * keyed toolview 组件：运行中显示占位行；生成失败显示失败原因（keyed 命中替换
 * 了通用行，原因只有本卡片能交代）；完成后内嵌播放器 + 保存路径行，播放器加载
 * 失败（/outputs 路由不可用等）时保留路径行，用户仍能定位文件。
 */
export function MediaToolview({ toolName, block, openFile, pathAction, quickAdd, home, t }: MediaToolviewProps) {
  const state = mediaViewFromBlock(block)
  const [loadFailed, setLoadFailed] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const noteTimer = useRef<number | undefined>(undefined)
  const announce = useCallback((text: string): void => {
    setNote(text)
    window.clearTimeout(noteTimer.current)
    noteTimer.current = window.setTimeout(() => { setNote(null) }, NOTE_DURATION_MS)
  }, [])
  useEffect(() => () => { window.clearTimeout(noteTimer.current) }, [])
  const copyPath = useCallback(async (path: string): Promise<void> => {
    announce(await copyText(path) ? t('mediaCopySuccess') : t('mediaCopyFailure'))
  }, [announce, t])
  const runPathAction = useCallback(async (path: string, action: MediaPathAction): Promise<void> => {
    if (pathAction === undefined) return
    const done = await pathAction(path, action)
    if (!done) {
      announce(action === 'reveal' ? t('mediaRevealFailure') : t('mediaOpenFailure'))
    }
  }, [pathAction, announce, t])

  /** 把这张卡片的产物交给工作台（`T6-1`）：登记素材，必要时顺手放进时间轴。 */
  const quickAddToWorkbench = useCallback(async (path: string, intoTimeline: boolean): Promise<void> => {
    if (quickAdd === undefined) return
    const kind = toolName === 'generate_image' ? 'image' as const : 'video' as const
    const result = await quickAdd({ path, kind, intoTimeline })
    if (result === undefined) {
      announce(t('mediaWorkbenchUnavailable'))
      return
    }
    announce(intoTimeline
      ? `${t(result.created ? 'mediaWorkbenchRegisteredTimeline' : 'mediaWorkbenchExistingTimeline')}${result.projectName}`
      : `${t(result.created ? 'mediaWorkbenchRegistered' : 'mediaWorkbenchExisting')}${result.projectName}`)
  }, [announce, quickAdd, toolName, t])

  const title = toolName === 'generate_video' ? t('mediaVideoTitle')
    : toolName === 'generate_image' ? t('mediaImageTitle')
      : toolName
  if (state.kind === 'running') {
    return (
      <div className="dshDesktopMediaTool" data-media-state="running">
        {title} · {t('mediaRunning')}
      </div>
    )
  }
  if (state.kind === 'failed') {
    return (
      <div className="dshDesktopMediaTool" data-media-state="failed">
        {state.reason === undefined ? `${title} ${t('mediaFailed')}` : `${title} ${t('mediaFailed')}: ${state.reason}`}
      </div>
    )
  }
  const pathRow = state.kind === 'media' ? (
    <div className="dshDesktopMediaMeta">
      <div className="dshDesktopMediaPath" title={state.localPath}>{displayPath(state.localPath, home)}</div>
      <div className="dshDesktopMediaActions">
        <button
          type="button"
          className="dshDesktopMediaButton"
          onClick={() => { void copyPath(state.localPath) }}
        >
          {t('mediaCopyPath')}
        </button>
        {quickAdd === undefined
          ? null
          : (
              <>
                <button
                  type="button"
                  className="dshDesktopMediaButton"
                  data-workbench-quick-add="attach"
                  onClick={() => { void quickAddToWorkbench(state.localPath, false) }}
                >
                  {t('mediaWorkbenchAttach')}
                </button>
                <button
                  type="button"
                  className="dshDesktopMediaButton"
                  data-workbench-quick-add="timeline"
                  onClick={() => { void quickAddToWorkbench(state.localPath, true) }}
                >
                  {t('mediaWorkbenchTimeline')}
                </button>
              </>
            )}
        {pathAction === undefined
          ? (
              <button
                type="button"
                className="dshDesktopMediaButton"
                onClick={() => { openFile(state.localPath) }}
              >
                {t('mediaOpenInSidebar')}
              </button>
            )
          : (
              <>
                <button
                  type="button"
                  className="dshDesktopMediaButton"
                  onClick={() => { void runPathAction(state.localPath, 'reveal') }}
                >
                  {t(document.documentElement.dataset.platform === 'darwin' ? 'mediaRevealMac' : 'mediaRevealOther')}
                </button>
                <button
                  type="button"
                  className="dshDesktopMediaButton"
                  onClick={() => { void runPathAction(state.localPath, 'open') }}
                >
                  {t('mediaOpenInSystem')}
                </button>
              </>
            )}
      </div>
      {note === null ? null : <div className="dshDesktopMediaNote" role="status">{note}</div>}
    </div>
  ) : null
  if (state.kind !== 'media' || loadFailed) {
    return (
      <div className="dshDesktopMediaTool" data-media-state="unavailable">
        <span>{title} {t(state.kind === 'media' ? 'mediaUnavailable' : 'mediaMissingPath')}</span>
        {pathRow}
      </div>
    )
  }
  return (
    <div className="dshDesktopMediaTool" data-media-state="ready">
      {state.prompt === undefined ? null : <div className="dshDesktopMediaPrompt">{state.prompt}</div>}
      {toolName === 'generate_video'
        ? (
            <video
              className="dshDesktopMediaPlayer"
              controls
              preload="metadata"
              src={state.src}
              onError={() => { setLoadFailed(true) }}
            />
          )
        : (
            <img
              className="dshDesktopMediaPlayer"
              alt={state.prompt ?? t('mediaImageAlt')}
              src={state.src}
              onError={() => { setLoadFailed(true) }}
            />
          )}
      {pathRow}
    </div>
  )
}

/**
 * 注册 generate_video / generate_image 的 keyed toolview，并把宿主路径动作
 * 注入卡片。`ctx.slots.inject` 的控制器归属调用方 fiber，插件卸载时随 apply
 * fiber 自动级联注销，无需外层 ctx.effect。
 * @param ctx - 浏览器 Cordis 上下文。
 */
export function applyMediaToolviews(ctx: ClientContext): void {
  ctx.slots.inject('tool.call.toolview', function* () {
    // Remote/连接装配可能晚于本插件挂载，注入函数在卡片渲染时再读取它们。
    const inject = (): {
      pathAction: MediaPathActionRunner | undefined
      quickAdd: WorkbenchQuickAddRunner | undefined
    } => ({ pathAction: mediaPathAction(ctx), quickAdd: workbenchQuickAdd(ctx) })
    yield ctx.slots.register({
      name: 'tool.call.toolview',
      key: 'generate_video',
      locale: 'threevideo',
      inject,
    }, MediaToolview)
    yield ctx.slots.register({
      name: 'tool.call.toolview',
      key: 'generate_image',
      locale: 'threevideo',
      inject,
    }, MediaToolview)
  })
}
