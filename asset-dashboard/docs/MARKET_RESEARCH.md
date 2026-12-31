# 人机大战二期 · 日报与聊天接入

沿用站点的所有者 MCP 连接。工具声明见 [mcp-tools.schema.json](./mcp-tools.schema.json)。三个工具都只允许所有者访问。日报应使用已有授权，只提交可追溯的公开研究数据，不提交账户、持仓、交易指令、付费凭证或私人资料。站点不会主动调用模型。以下为调用契约，不是已启用的日报配置。

## 日报最短路径

1. 先调用 `get_research_coverage({})`，优先收集缺失、过期以及本次已更新的指标。查不到的留空。不生成示例行情，不把采集时间伪装成发布时间。
2. 调用 `write_market_research`。按回执判断逐项结果，即使 HTTP 成功也要检查 MCP 的 `isError` 和业务字段 `failed`。
3. 用 `read_market_research({batch_id})` 回读本批的凭据和实际新增版本，再看覆盖率。若响应中断先按批次查询。仅修复失败行时用新批次，原批次重试必须完全相同。不要因结算延迟或评审失败重复记账。

## 接口

时间戳统一使用带秒和时区的 ISO 8601，可有 1 至 3 位毫秒，时区用 Z 或 ±HH:MM。返回时间按 UTC 规范化。交易日期按北京时间。查询市场日期按各指标所属市场。每次请求正文最多 65,536 个字符。未声明的参数不传。

### write_market_research

| 参数 | 类型与约束 |
|---|---|
| batch_id | 必填。1 至 96 位英文字母、数字、下划线、点或连字符，按所有者隔离 |
| observations | 必填。1 至 50 个观测对象，保持顺序 |

每个观测对象使用以下字段。

| 字段 | 类型与规则 |
|---|---|
| series_id | 必填字符串，仅下方目录中的代码 |
| value | 必填有限数值。百分数用百分数值，基点用 bp。分位与股息率为 0 至 100，点数、价格和倍数须为正 |
| unit | 必填字符串，最长 20，严格匹配目录 |
| observed_at | 必填，来源所对应的实际观测时刻。红利收盘需在有效交易日收盘时或之后 |
| published_at | 可选。来源准确发布时间，未知填 null 或省略 |
| collected_at | 必填，实际采集时刻。观测 ≤ 已知发布 ≤ 采集 ≤ 站点接收 |
| source_name | 必填非空字符串，最长 100。填写可追溯的来源名称 |
| source_url | 必填公开 HTTPS 证据页，最长 700，不带账号或令牌 |
| status | 必填，固定 verified。核实由提交方负责，站点校验格式与口径，不代替查证 |
| frequency | 默认 daily。仅目录带周频的指标可传 weekly |
| window | 两项沪深 300 分位必填，最长 16，正整数接 D、M 或 Y，如 250D、120M、10Y。统一使用一致的来源和窗口 |
| basis | 市盈率必填 static、ttm 或 forward，标普远期仅 forward。两项红利必填字符串 000922。PB 分位不传。其他指标省略 |

返回 `batch_id, digest, replayed, success, skipped, failed, revised, errors, settlement`。success 包含新增及修订，revised 是其中的修订数。errors 给出从 0 开始的 index 和 reason。相同批次同载荷复用原始计数，replayed 为 true。换内容复用批次会拒绝。批内同代码同观测时刻只取首条合法数据，相同跳过，冲突报错。跨批次该键下内容完全相同跳过，采集时间、来源、口径或值变动会产生新版本。修正时沿用原观测时间并换批次，不用口径变更覆盖原始含义。不要混用 PE 口径。settlement 取 ok、pending、paused 或 unchanged。研究数据已成功入库时，结算延迟由下一次行情、成本或有效研究写入再检查。

### read_market_research

所有参数可选，可组合过滤。

| 参数 | 类型与规则 |
|---|---|
| series_id | 一个目录代码 |
| asset | CSI300、SP500、NASDAQ100、GOLD、DIVIDEND 之一，含辅助指标 |
| from, to | 含首尾的 YYYY-MM-DD 观测日期，from 不晚于 to |
| as_of | 不晚于当前时刻，默认站点当前时间 |
| batch_id | 原写入批次，回读实际写入的版本，含回执 |
| latest_only | 布尔。一般默认 true，每指标仅最新有效值。查指定批次或 include_history 为 true 时默认 false |
| include_history | 布尔，默认 false。设为 true 可查看已被修订的旧版本。查看各日最终版本只需设置 latest_only 为 false |
| limit, offset | 分页整数。limit 为 1 至 100，默认 50。offset 从 0 开始，默认 0 |

返回 as_of、total、observations，按观测时刻与版本倒序。按批次另返回 receipt，未入库或当时尚不可见为 null。观测保留原字段，增加 version、revision、batch_id、digest、supersedes、superseded_at、first_ingested_at、ingested_at、available_at、valid_until 和 valid。所有修订从该版本实际入库才可见。as_of 早于修订时仍能读取原版，早于首次入库时查不到。已被替换或已过期的版本不进入最新有效结果。

### get_research_coverage

可选 asset 和 as_of，含义同上。返回 as_of、assets、catalog。每个资产给出 asset、required、available、missing、stale、ready、reasons、indicators、count、最近行情日期 date 和最近入库时间 updated_at（有数据时）。indicators 包含数值、单位、日期、来源、版本、口径及有效期。catalog 给出指标、评审字段、市场、单位、交易日数、相关资产和周频支持。ready 只表示市场证据齐全，个人档案等另在冻结时校验。

## 日报负责写入的 15 项指标

| series_id | 含义 | unit | 市场 | 日频有效交易日数 | 可用周频 |
|---|---|---|---|---:|---|
| CSI300_PE_PERCENTILE | 沪深 300 PE 历史分位 | % | CN | 3 | 否 |
| CSI300_PB_PERCENTILE | 沪深 300 PB 历史分位 | % | CN | 3 | 否 |
| CN10Y | 中国十年期国债收益率 | % | CN | 2 | 否 |
| SP500_FORWARD_PE | 标普 500 远期市盈率 | x | US | 3 | 是 |
| NASDAQ100_PE | 纳指 100 市盈率 | x | US | 3 | 是 |
| US10Y | 美国十年期国债收益率 | % | US | 2 | 否 |
| US10Y_REAL | 美国十年期实际利率 | % | US | 2 | 否 |
| VIX | 波动率指数 | points | US | 2 | 否 |
| DXY | 美元指数 | points | US | 2 | 否 |
| XAUUSD | 国际现货黄金 | USD/oz | US | 1 | 否 |
| DIVIDEND_CLOSE | 中证红利收盘 | points | CN | 1 | 否 |
| DIVIDEND_YIELD | 中证红利股息率 | % | CN | 3 | 否 |
| US_HY_OAS | 美国高收益债信用利差 | bp | US | 2 | 否 |
| SP500_EPS_FORWARD | 标普 500 预期 EPS | USD、USD/share 或 points | US | 3 | 是 |
| SP500_EPS_REVISION | 标普 500 盈利预期修正 | % | US | 3 | 是 |

日频从观测日算到随后第 N 个有效交易日收盘前，周频从观测时刻算 10 个自然日，入库不会延长有效期。上午可以使用仍有效的上期观测。CN 使用北京时间 15 点，US 采用纽约时间 16 点及已列出的提前收盘日 13 点，随夏令时切换。日历沿用站点中国假日表和[纽约证券交易所日历](https://www.nyse.com/trade/hours-calendars)，当前覆盖 2025 至 2027 年，叠加已记录休市。区间外需补年度日历，仅按周末与已记录休市判断。利率、黄金、外汇等使用所属市场的交易日代理，并非各自完整发布日历。月频暂未开放。规则集中在 src/research.ts。

### 站点自动计算与评审条件

沿用收盘价和汇率流水。中证红利使用 [000922 价格指数](https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/indices/detail/files/zh_CN/932021_Index_Methodology_cn.pdf)，不含现金分红再投资。每日一条 DIVIDEND_CLOSE 也用于历史回放与结算。首次接入可按可核实来源补历史，入库时间据实保留。

站点计算已有历史峰值及距高点幅度、连续 20 日最高价到最新价的回撤、1/3/5/10/20 个交易日收益与人民币收益。美股人民币收益按两端汇率折算，缺汇率不推算。相对表现取中证红利与同期沪深 300 的 20 日收益差，需连续 21 个红利收盘及两端沪深 300 收盘。收益与回撤以 ratio 返回，展示转百分数。日报不要重复写入这些衍生值。

| 资产 | 必需评审字段 |
|---|---|
| CSI300 | drawdown20、peOrPbPercentile（PE 或 PB 任一有效）、cnRate |
| SP500 | drawdown20、forwardPE、us10y、vix |
| NASDAQ100 | drawdown20、valuation、realYield |
| GOLD | cnyGold、usdGold、dollarIndex、realYield。可用已有行情内的美元金价或单独 XAUUSD |
| DIVIDEND | dividendBenchmark、dividendYield、cnRate、relativeCSI300 |

## 交易归属日与行情同步宽限期（v2.3-official）

- 保留原赛季起点、评审期限和 T+60 计分。新建交易未指定 date 时使用北京时间当天，重试沿用原请求及幂等键。历史封存不迁移。
- 首次确认 first 决定资格和 15 分钟 deadline。day 是交易归属日，recorded_at 是服务器建账时间，snapshot_frozen_at 是实际冻结时间，sealed_at 为封存时间。全年按交易归属日分季。
- benchmarkDay 优先使用可信计价日 actual_price_date、真实提交时间和核验日历支持的 product_rule，否则采用 trade_date_proxy，休市时 holiday_adjusted。按交易归属日在对应市场的有效收盘计价，美股须有汇率。估算不取消参赛。
- timing 可选 intraday、after_close、pre_open、closed。marketCutoff 为首次确认与交易归属日有效收盘的较早时刻。盘后只允许截止前已知事实、可以证明已公开的首版观测和当日终值。无发布时间的独立指标用入库时间判定。不得参考后续新闻、修订或行情。申购时点不得用建账时间推断。
- get_research_coverage 和 get_battle_summary 共用 reference_date、expected_date、freshness（fresh、grace、expired）、waiting_for_sync、grace_fields 与 grace_until。收盘及其直接衍生指标在 fresh_until 起进入宽限，至下一有效交易日当地 09:30 开盘前有效，valid_until 为排他上界。缺中间行情不能跳日，独立估值、利率、VIX 等不延长。ready 仍要求全部必要证据齐全。
- get_review 返回封存状态、official、pricing_status 和 settlement_status。已参赛但无可靠起价时为 waiting 和 waiting_price，计入待验证。价格写入后按 benchmark_day 关联并更新为 priced 和 pending，T+60 到期为 settled。冻结证据和认可度不随行情重算。跨日补录仅回放。

## 聊天记账工作流

1. 原有确认一次即可。先 read_config_execution 查重并取得 revision，按现有声明逐笔 create_execution_entry，使用当前 expected_revision 和各自的 idempotency_key。成功后检查 recorded、entry_id，逐笔调用 read_config_execution({entry_id}) 核对，后续用最新修订号。整批完成回读后，再处理所有 next_review。
2. 若 next_review.required 为 true，核对 entry_id 和 deadline，执行 action 指定的 claim_reviews({entry_id})。job 为空就查询 get_review({entry_id}) 确认。自动定投和纯历史回放不做即时原判。
3. 只用 job.input 冻结事实、研究档案和 brief 形成独立研究点评。首次确认即冻结截止时刻、市场版本与来源、交易前状态及档案。后续修订不回填。资料不足必须列明缺项，禁止编造认可度。
4. 调用 seal_review，原样传回 job_id、entry_id、economic_version、digest、lease，另传 idempotency_key（10 至 96 位字母、数字、下划线或连字符）、result，可传 model、reasoning（未知可省略）。租约 4 分钟，首次确认后 15 分钟为按时截止，24 小时内补做只按实际时间标注，逾期不计正式分。研究点评 official 为 false。北京时间 2027 年 1 月 1 日零点起新确认的当日手动记录按 v2.3-official 自动判定资格。跨日补录、缺项或超时不计分。封存成功任务状态为 sealed，error、lease 与 until 为空。按原交易年查询 get_battle_summary({year})，胜负按 T+60 统计。同日同向同路径拆单取最早合格原判，机会差额按合格本金合计。历史记录继续使用原规则。
5. result 仅包含 status（scored 或 insufficient_data）、p_user_win_bp（整数 0 至 10000 或资料不足时 null）、evidence（最多 12 个 {field,text}，评分至少引用两个不同的冻结 facts 键）、counterpoint、fit、execution 和 missing（最多 30 条字符串，资料不足时必填缺项）。fit 和 execution 都为 {rating,reason}。fit 取 aligned、mixed、misaligned、insufficient_data 之一，execution 取 appropriate、aggressive、conservative、insufficient_data 之一。说明文字非空且每项不超过 500 字符。
6. 用 get_review({entry_id}) 核对 review_id 与封存结果，再统一反馈。回执不明先查原记录，禁止重记交易或重抽已封存答案。评审失败单独报告，不回滚交易和预算。

网页录入进入同一队列。claim_reviews({}) 保留给已有补漏消费者，每次取一笔。聊天中的下一步由调用端执行，MCP 回执不能自行启动对话。没有消费者时，网页录入或中途退出可能漏评。收盘价写入 /api/market-close、成本更新 /api/costs 及成功研究写入都会独立检查到期结算，行情修订保留旧结算并追加新版本，不修改 AI 原判。没有新事件时不会凭空唤起模型或定时重试。
