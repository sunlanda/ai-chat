import type { Locale } from '../../types/chat'

export const zhCN = {
  'lang.label': '切换语言',

  'widget.launcher': '打开在线客服',
  'widget.title': 'AI 客服',
  'widget.subtitle': '基于知识库 · 即时回答',
  'widget.close': '关闭对话',
  'widget.online': '在线',
  'widget.greeting':
    '你好呀 👋 我是你的专属客服助手，已经学习过本公司的产品手册与常见问题。\n\n产品参数、价格政策、售后流程都可以直接问我，我会附上原文出处。',
  'widget.quickRepliesLabel': '你可以这样问',
  'widget.poweredBy': 'AI 客服',

  'quick.price': '产品价格',
  'quick.shipping': '什么时候发货？',
  'quick.returns': '如何申请退货？',
  'quick.human': '转人工客服',

  'composer.placeholder': '输入你的问题…',
  'composer.send': '发送',
  'composer.stop': '停止生成',
  'composer.attach': '添加图片',
  'composer.hint': 'Enter 发送 · Shift+Enter 换行',
  'composer.disclaimer': '内容由 AI 生成，请核实',
  'composer.uploading': '上传中',
  'composer.removeImage': '移除图片',
  'composer.errorType': '仅支持 PNG / JPG / WEBP / GIF 图片',
  'composer.errorSize': '图片不能超过 5MB',
  'composer.errorUpload': '图片上传失败，请重试',
  'composer.errorMax': '一次最多发送 3 张图片',
  'composer.counter': '{count}/3',

  'message.typing': '正在输入',
  'message.error': '抱歉，连接刚刚断开了，请稍后再试一次。',
  'message.stopped': '已停止生成',
  'message.tapToZoom': '查看大图',

  'citations.label': '参考来源',
  'citations.expand': '展开来源',
  'citations.collapse': '收起来源',
  'citations.match': '匹配度 {score}',

  'lightbox.title': '查看图片',
  'lightbox.close': '关闭',
  'lightbox.download': '保存到本地',
  'lightbox.downloading': '保存中…',
  'lightbox.zoomIn': '放大',
  'lightbox.zoomOut': '缩小',
  'lightbox.hint': '点击图片可放大 / 还原，按 Esc 关闭',
  'lightbox.error': '保存失败，请右键另存为',
} as const

export type MessageKey = keyof typeof zhCN
export type Dictionary = Record<MessageKey, string>
export type LocaleMessages = Partial<Record<Locale, Record<string, string>>>
