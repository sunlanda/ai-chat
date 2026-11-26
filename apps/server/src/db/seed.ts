import { config } from '../config.js'
import { countUsers, createTenant, createUser, listTenants } from './repo/tenants.js'
import { insertDocument, listDocuments } from './repo/documents.js'
import { hashPassword } from '../services/authService.js'
import { ingestQueue } from '../services/ingest/queue.js'
import { storeKnowledgeFile } from '../services/uploads.js'
import type { Tenant } from '../types.js'
import { newId, nowIso } from '../utils/id.js'
import { logger } from '../utils/logger.js'

/** Stable keys so the bundled demo site can talk to a fresh install. */
const DEMO_PUBLIC_KEY = 'pk_live_demo_aurora'
const DEMO_SECRET_KEY = 'sk_live_demo_aurora'

const MANUAL = `# Aurora 系列产品手册

## 产品概览

Aurora 系列目前包含三款产品：Aurora Studio 无线降噪耳机、Aurora Watch 智能手表、以及 Aurora Mini 便携蓝牙音箱。三款产品共享同一个 Aurora App，可在应用内统一管理固件升级与音效设置。

The Aurora line includes three products: Aurora Studio noise-cancelling headphones, Aurora Watch, and the Aurora Mini portable speaker. All three are managed from the same Aurora app for firmware updates and sound settings.

![Aurora Studio 耳机实拍](/samples/aurora-headphones.png)

## 技术规格

Aurora Studio：40mm 动圈单元，主动降噪深度最高 42dB，蓝牙 5.3 与多点连接，单次续航 38 小时（开启降噪为 28 小时），重量 268 克，支持 USB-C 快充与 3.5mm 有线模式。

Aurora Studio specs: 40mm dynamic drivers, up to 42dB active noise cancellation, Bluetooth 5.3 with multipoint, 38 hours of playback (28 with ANC), 268 grams, USB-C fast charging and a 3.5mm wired mode.

Aurora Watch：1.4 英寸 AMOLED 屏幕，5ATM 防水，支持心率、血氧与睡眠监测，典型续航 12 天，支持 20 种运动模式。

Aurora Watch: 1.4-inch AMOLED display, 5ATM water resistance, heart rate, SpO2 and sleep tracking, 12-day typical battery, 20 sport modes.

Aurora Mini：360 度环绕发声，IPX7 防水，续航 16 小时，支持两台音箱串联组成立体声。

Aurora Mini: 360-degree sound, IPX7 waterproof, 16-hour battery, stereo pairing with a second unit.

## 价格与购买

Aurora Studio 标准版售价 ¥899，降噪旗舰版 ¥1,199；Aurora Watch 售价 ¥1,299；Aurora Mini 售价 ¥399。官网下单全场包邮，教育认证用户可享 9 折，企业采购 10 台以上请联系销售获取报价。

Aurora Studio starts at ¥899 (flagship ANC version ¥1,199), Aurora Watch is ¥1,299 and Aurora Mini is ¥399. Shipping is free on the official store, students get 10% off with verification, and bulk orders above 10 units should contact sales.

## 配对与使用

首次使用请长按电源键 3 秒进入配对模式，指示灯蓝色快闪后，在手机蓝牙列表中选择「Aurora Studio」即可。若需要连接第二台设备，再次长按电源键 3 秒切换到多点模式。

To pair, hold the power button for 3 seconds until the LED flashes blue, then select "Aurora Studio" in your phone's Bluetooth list. Hold the button again for 3 seconds to switch to multipoint mode.

## 电池与充电

请使用原装 USB-C 线缆充电，约 2 小时可以充满。电量低于 10% 时指示灯变为红色慢闪；长期存放建议每 3 个月充电一次，避免电池过放。

Charge with the bundled USB-C cable; a full charge takes about 2 hours. Below 10% the LED blinks red slowly. If you store the product for months, top it up every 3 months to avoid deep discharge.

## 常见故障

无法开机：先充电 30 分钟，再长按电源键 10 秒执行复位。

蓝牙频繁断连：在手机中删除配对记录后重新配对，并确认设备 2 米内没有路由器等强干扰源。

单侧无声：检查耳塞是否堵塞，或在 Aurora App 中执行「耳塞贴合度检测」。

Won't power on: charge for 30 minutes, then hold the power button for 10 seconds to reset.

Frequent Bluetooth drops: delete the pairing, pair again, and keep the device within 2 metres of the phone, away from routers.

One side silent: check the nozzle for blockage, or run the "ear tip fit test" in the Aurora app.
`

const AFTER_SALES = `# 售后服务政策

## 退换货规则

自签收之日起 7 天内，商品未使用且包装完整可申请无理由退货；15 天内出现非人为性能故障可申请换货。定制刻字商品、已激活的耳塞套等贴身配件不支持无理由退货。

Within 7 days of delivery you may return unused products in original packaging, no questions asked. Within 15 days, defects that are not caused by misuse qualify for an exchange. Personalised engraving and opened ear tips are excluded.

## 保修政策

主机享受 12 个月保修，电池与充电线等配件为 6 个月。保修期内非人为损坏免费维修；进水、跌落、私自拆机不在保修范围内。保修凭订单号即可，无需保留纸质发票。

The main unit carries a 12-month warranty, accessories such as batteries and cables 6 months. Repairs for non-user damage are free; liquid damage, drops and unauthorised disassembly are excluded. Your order number is enough — no paper invoice needed.

## 退款时效

退货签收后 1 个工作日内完成质检，通过后 3 个工作日内原路退款。银行卡支付一般 1-3 个工作日到账，第三方支付平台可能延迟至 7 个工作日。

We inspect returned items within 1 business day and refund within 3 business days. Card refunds usually land in 1-3 business days; third-party wallets may take up to 7.

## 联系人工客服

在线客服工作时间为每天 9:00-21:00。紧急问题可拨打 400-800-1234，或在 Aurora App 内提交工单，我们会在 24 小时内回复。

Live chat is staffed 9:00-21:00 daily. For urgent issues call 400-800-1234, or open a ticket in the Aurora app — we reply within 24 hours.
`

const SHIPPING = `# 配送与发票说明

## 配送范围与时效

中国大陆地区默认使用顺丰或京东物流，现货商品在付款后 24 小时内发出，一线城市 1-2 天送达，其他地区 3-5 天。港澳台及海外订单使用 DHL，通常 5-8 个工作日送达。

Mainland China orders ship with SF Express or JD Logistics within 24 hours of payment: 1-2 days for tier-1 cities, 3-5 days elsewhere. Hong Kong, Macao, Taiwan and overseas orders ship with DHL in 5-8 business days.

## 运费规则

单笔订单满 ¥199 免运费，未满收取 ¥12 运费。偏远地区（新疆、西藏、内蒙古部分地区）需加收 ¥15 偏远附加费。退货运费由责任方承担：质量问题我们承担，无理由退货由买家承担。

Free shipping over ¥199, otherwise ¥12. Remote areas (parts of Xinjiang, Tibet and Inner Mongolia) add a ¥15 surcharge. Return shipping is paid by whoever is at fault: us for defects, the buyer for change-of-mind returns.

## 发票

支持开具电子普通发票与增值税专用发票。下单时填写抬头与税号，电子发票会在发货后 24 小时内发送到预留邮箱；专票需提供完整开票资料，审核后 3 个工作日内寄出。

We issue electronic VAT invoices and special VAT invoices for businesses. Fill in the title and tax number at checkout; e-invoices arrive by email within 24 hours of shipping. Special invoices are posted within 3 business days after review.

## 修改地址

订单发货前可在「我的订单」中自助修改收货地址；已发货订单请联系客服尝试拦截，成功率取决于物流节点，无法保证。

You can change the delivery address in "My orders" before dispatch. After dispatch, contact support and we will attempt an interception, though success depends on the courier.
`

const DEMO_DOCS = [
  { filename: 'aurora-product-manual.md', title: 'Aurora 系列产品手册', content: MANUAL },
  { filename: 'after-sales-policy.md', title: '售后服务政策', content: AFTER_SALES },
  { filename: 'shipping-and-invoice.md', title: '配送与发票说明', content: SHIPPING },
]

export interface BootstrapResult {
  tenant: Tenant
  createdTenant: boolean
  createdAdmin: boolean
}

/**
 * Idempotent first-run setup: one tenant, one owner account, and (optionally)
 * a small bilingual knowledge base so the widget answers something meaningful
 * right after `docker compose up`.
 */
export async function bootstrap(options: { demo?: boolean } = {}): Promise<BootstrapResult> {
  const demo = options.demo ?? true
  let tenant = listTenants().find((item) => item.slug === 'demo') ?? null
  let createdTenant = false

  if (!tenant) {
    tenant = createTenant({
      id: newId('tenant'),
      name: config.auth.tenantName,
      slug: 'demo',
      publicKey: DEMO_PUBLIC_KEY,
      secretKey: DEMO_SECRET_KEY,
      createdAt: nowIso(),
    })
    createdTenant = true
    logger.info(`Created default tenant "${tenant.name}"`)
  }

  let createdAdmin = false
  if (countUsers() === 0) {
    createUser({
      id: newId('user'),
      tenantId: tenant.id,
      email: config.auth.adminEmail,
      passwordHash: hashPassword(config.auth.adminPassword),
      name: '管理员',
      role: 'owner',
      createdAt: nowIso(),
    })
    createdAdmin = true
    logger.warn(
      `Created admin account ${config.auth.adminEmail} — change ADMIN_PASSWORD before exposing this deployment.`,
    )
  }

  if (demo && listDocuments({ tenantId: tenant.id, limit: 1 }).total === 0) {
    for (const doc of DEMO_DOCS) {
      const id = newId('doc')
      const buffer = Buffer.from(doc.content, 'utf8')
      const { key, size } = await storeKnowledgeFile(tenant.id, id, doc.filename, buffer, 'text/markdown')
      insertDocument({
        id,
        tenantId: tenant.id,
        title: doc.title,
        filename: doc.filename,
        mime: 'text/markdown',
        size,
        storageKey: key,
        createdAt: nowIso(),
      })
      ingestQueue.enqueue(id, tenant.id)
    }
    logger.info(`Queued ${DEMO_DOCS.length} demo knowledge documents`)
  }

  return { tenant, createdTenant, createdAdmin }
}

export { DEMO_PUBLIC_KEY, DEMO_SECRET_KEY }
