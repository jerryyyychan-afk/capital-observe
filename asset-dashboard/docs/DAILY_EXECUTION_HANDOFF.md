# ChatGPT 日报交易写入交接

更新：2026-11-19，Asia/Shanghai。沿用原资本观察插件和 https://example.invalid/mcp，沿用 execution.journal.v2，没有第二套账本。所有 MCP 调用须由 Sites 提供身份，并由服务器验证所有者。服务令牌不能冒充所有者调用交易写工具。

## 工具

- read_config_execution：可选 from/to/asset/entry_id/plan_id/include_notes/include_history，返回 revision、updatedAt、serverTime、记录及计划。
- create_execution_entry：五类资产之一（SP500 标普500、NASDAQ100 纳指100、GOLD 黄金、CSI300 沪深300、DIVIDEND 红利基金）、side=buy|sell（赎回用 sell）、date=YYYY-MM-DD、amount_yuan 为人民币元十进制字符串、execution_status=confirmed|unconfirmed，可选 note/nav/plan_id。
- update_execution_entry：entry_id、更正 reason、changes。支持日期、金额、方向、分类、备注、净值，以及 execution_status=confirmed|unconfirmed|cancelled。撤销保留历史。定投实际日期可改，原计划日期仍保留去重。
- manage_recurring_plan：action=create|update|pause|resume|stop。新建需 asset/amount_yuan/start_date/frequency；其他需 plan_id。可改 end_date（空字符串移除）及 skip_dates（完整替换停投日期列表，最多366天）。公告停投日期优先，未传列表保留原值。永久停止不能恢复。

三个写工具共同必填：expected_revision（最近读取的修订号）、idempotency_key（16–100位字母数字、横线、下划线，同一操作重试原样复用）、user_confirmed=true（用户已确认具体内容）。这些是账本写入，不执行金融交易，不改变实际资产总额。净值仅作记录，不计算份额或资产。

## 日报流程

自动定投已经自动入账并计入 days 日报汇总，标注“按计划自动记录”。不要每天询问是否执行，不展示逐笔确认表单，不用调用更新工具确认。仅在用户主动反馈漏扣、金额不符时更正或撤销原记录。以下写入流程仅用于用户主动新增或修改。

1. 使用真实工具发现结果核对名称和参数。每日报告仅调用读取工具；不能把建议或定时推送当成用户写入确认。
2. 用户说“记录今天黄金加仓1200元”后，按北京时间解析日期，先读取该日期/分类。检查是否已有对应自动定投记录；不能把同一笔定投另存一遍。额外买入应明确作为新记录。
3. 显示资产、方向、日期、人民币金额，取得用户确认。用户已明确确认同一份预览时无需重复询问。
4. 使用刚读到的修订号和唯一幂等键调用创建或更新。更正已有自动定投用 update_execution_entry，同笔不要再次创建，也无需额外确认其成交状态。
5. 写入返回 ok=true、entry_id/plan_id、revision、server_confirmed_at。再次调用返回的 readback，核对 ID、金额、日期、方向或计划状态，读取修订号应大于等于写入修订号。服务器时间证明账本保存，不证明银行实际扣款。
6. 仅成功且回读一致才说“已保存”。网络结果不明确时复用原幂等键及全部参数重试。REVISION_CONFLICT 先回读核对，不能盲目覆盖。ENTRY_EXISTS 返回 existing_entry_id，应读取已有记录；已入账无需操作，只有用户要求更正时才修改。其他失败明确显示原因。

## 汇总与自动定投

- entries 包含筛选记录；撤销记录可按 ID 查询。自动定投 executionStatus=recorded，confirmationRequired=false，sourceLabel=按计划自动记录；撤销记录不计入汇总。
- days 是日报默认记账汇总，直接包含自动定投，无需每日确认。
- automaticDays 是 days 已包含的自动记录子集，仅供展示来源，不能重复相加或从 days 扣除。
- journalDays 为网站独立记账口径，包含已确认和按计划自动记录，不能称已执行汇总。
- 汇总和记录的 *Minor 为人民币分；输入 amount_yuan 为人民币元。
- 原网页手动登记的买卖作为用户报告；自动定投按频率入账并计入日报，按来源注明“按计划自动记录”，不等同于银行接口核验，无需每天手动生成或确认。人工更正或撤销不会被同步覆盖。
- MCP 读取是纯只读，不隐式生成记录。后台更新、网页同步与保存计划负责自动记录。
- weekdays 为国内工作日含调休；trading 为周一至周五跳过国内节假日，不等于境外市场或具体产品交易日。调休周六不会算为 trading。产品公告使用计划停投日期。缺少年份日历时返回覆盖限制，不能推断开市。

## 验收与边界

隔离 SQLite 和本地 Worker/D1 验证：黄金1200创建/回读、同请求重复、1500更正和历史、定投暂停和恢复、调休周六、非所有者拒绝、实际资产不变、自动记录计入汇总、无需确认、更正与去重、写入结果丢失重试。正式账本不插入测试交易。

发布后由原日报对话发现工具、核验宿主权限，再用用户授权的一笔真实记录完成跨 ChatGPT 写入/回读。隔离测试通过与发布不代表真实日报对话已完成写入。

原每日14:00日报任务与推送交互由日报对话维护，本轮不创建替代日报任务。推送按钮能否唤起工具需宿主实测；如不支持，从日报进入对话填写与确认，使用同一 MCP 工具，无需打开网站。
