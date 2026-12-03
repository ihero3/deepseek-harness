/**
 * Threevideo client locale dictionary and namespace declaration.
 *
 * Own translations for the overlay auth UI — self-contained so the plugin
 * does not depend on any desktop-shell locale surface.
 */

const threevideoZh = {
  account: 'Threevideo 1$ ≈ 30M token',
  close: '关闭',
  signInTitle: '登录 Threevideo 账号',
  signIn: '登录',
  signingIn: '登录中…',
  email: '邮箱',
  password: '密码',
  enterCredentials: '请输入邮箱和密码',
  createAccount: '注册账号',
  apiKeyHint: '登录后自动申请并配置 API Key，默认使用 deepseek-v4-pro 模型。',
  loggedInNotice: '已登录 Threevideo，API Key 已自动配置',
  accountBalance: '账户余额',
  apiKeyReady: 'API Key 已就绪',
  apiKeyNotCreated: 'API Key 未创建',
  settings: '设置',
  shareInviteLink: '分享邀请链接',
  signOut: '退出登录',
  inviteCopied: '分享链接已复制到剪贴板',
  copyFailed: '复制失败，请手动选中链接复制',
  sessionExpired: '登录已过期，余额暂停刷新',
  sessionOffline: '网络不可用，余额为上次同步结果',
  reauth: '重新登录',
  back: '返回',
  mediaVideoTitle: '生成视频',
  mediaImageTitle: '生成图片',
  mediaRunning: '正在生成…',
  mediaFailed: '失败',
  mediaUnavailable: '结果无法在对话内预览',
  mediaMissingPath: '结果已保存到本地 outputs 目录',
  mediaCopyPath: '复制路径',
  mediaCopySuccess: '已复制完整路径',
  mediaCopyFailure: '复制失败，请手动选中路径复制',
  mediaOpenInSidebar: '在侧边栏打开',
  mediaOpenInSystem: '用系统应用打开',
  mediaRevealMac: '在访达中显示',
  mediaRevealOther: '在文件夹中显示',
  mediaRevealFailure: '未能打开所在文件夹，可复制路径手动打开',
  mediaOpenFailure: '未能调用系统应用，可复制路径手动打开',
  mediaWorkbenchAttach: '发送到工作台',
  mediaWorkbenchTimeline: '放入时间轴',
  mediaWorkbenchUnavailable: '工作台没有响应：确认 dsh-image-video 插件已启用',
  mediaWorkbenchRegisteredTimeline: '已登记并放入时间轴：',
  mediaWorkbenchExistingTimeline: '已在素材里，放入时间轴：',
  mediaWorkbenchRegistered: '已发送到工作台：',
  mediaWorkbenchExisting: '工作台里已有这条素材：',
  mediaImageAlt: '生成的图片',
} as const

export type ThreevideoKey = keyof typeof threevideoZh

const threevideoEn = {
  account: 'Threevideo 1$ ≈ 30M token',
  close: 'Close',
  signInTitle: 'Sign in to your Threevideo account',
  signIn: 'Sign in',
  signingIn: 'Signing in…',
  email: 'Email',
  password: 'Password',
  enterCredentials: 'Please enter your email and password.',
  createAccount: 'Create an account',
  apiKeyHint: 'Your API key is configured automatically after sign-in. The default model is deepseek-v4-pro.',
  loggedInNotice: 'Signed in to Threevideo. API key configured automatically.',
  accountBalance: 'Account balance',
  apiKeyReady: 'API key ready',
  apiKeyNotCreated: 'API key not created',
  settings: 'Settings',
  shareInviteLink: 'Share invite link',
  signOut: 'Sign out',
  inviteCopied: 'Invite link copied to clipboard',
  copyFailed: 'Copy failed. Select the link and copy it manually.',
  sessionExpired: 'Session expired; the balance is not refreshing',
  sessionOffline: 'Offline; showing the last synced balance',
  reauth: 'Sign in again',
  back: 'Back',
  mediaVideoTitle: 'Generate video',
  mediaImageTitle: 'Generate image',
  mediaRunning: 'Generating…',
  mediaFailed: 'failed',
  mediaUnavailable: 'The result cannot be previewed in chat',
  mediaMissingPath: 'The result was saved under local outputs',
  mediaCopyPath: 'Copy path',
  mediaCopySuccess: 'Full path copied',
  mediaCopyFailure: 'Copy failed. Select the path and copy it manually.',
  mediaOpenInSidebar: 'Open in sidebar',
  mediaOpenInSystem: 'Open in system app',
  mediaRevealMac: 'Show in Finder',
  mediaRevealOther: 'Show in folder',
  mediaRevealFailure: 'Could not open the folder. Copy the path and open it manually.',
  mediaOpenFailure: 'Could not open the system app. Copy the path and open it manually.',
  mediaWorkbenchAttach: 'Send to workbench',
  mediaWorkbenchTimeline: 'Add to timeline',
  mediaWorkbenchUnavailable: 'The workbench did not respond. Check that dsh-image-video is enabled.',
  mediaWorkbenchRegisteredTimeline: 'Registered and added to timeline: ',
  mediaWorkbenchExistingTimeline: 'Already in assets; added to timeline: ',
  mediaWorkbenchRegistered: 'Sent to workbench: ',
  mediaWorkbenchExisting: 'Already in workbench assets: ',
  mediaImageAlt: 'Generated image',
} satisfies Record<ThreevideoKey, string>

/** Combined zh/en bundle passed to `ctx.locale.register('threevideo', …)`. */
export const threevideoLocale = { zh: threevideoZh, en: threevideoEn }

// Augment the upstream slot locale registry so `TranslateNS<'threevideo'>`
// resolves against this plugin's keys in any consumer that imports it.
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    threevideo: ThreevideoKey
  }
}
