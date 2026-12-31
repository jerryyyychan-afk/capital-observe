// Generated from actual frontend source; run scripts/generate-product-presentation.mjs.
export const presentation = {
  "sourceHashes": {
    "src/App.tsx": "d2eae90d5437e3c752de548f66523a087a62e39c1f5ba65870815527e7d6e7af",
    "src/ActiveAccount.tsx": "996413520629f6233fc90d38aea88057b74f384a508037d0922654763e0c5791",
    "src/Vault.tsx": "d4f36e97c8863478b2c334d6796b153d46e29c120d98a8dcd3f4478356bac439",
    "src/Blueprint.tsx": "046d2c79c510af5579b0d993e4ebe7af79f3cb9a6ae559befb216e81f4d0ce93",
    "src/PlanLinks.tsx": "73fed60725522278217c13d64dba8b2d5c025ef09abb75336cdb056711a1da93",
    "src/ExecutionPanel.tsx": "72244681c79cb79d086da051dac4fd8937030eae1fbe302adc84cf5abd10d53b",
    "src/Positions.tsx": "5384a97109b6259fbe1bc1d7ce0bac1012f96dd14d22416b2997af7c495ad441",
    "src/interactions.tsx": "af4adf93ef6203cd76c69b995569971b2c160c410975b611873fbc6630bd763f",
    "src/GameShelf.tsx": "434757ebb7264a750b647b0163db90bf73d0e52534f114040ff66819f26015ab"
  },
  "components": {
    "module": {
      "text": [],
      "attributes": []
    },
    "assetColor": {
      "text": [],
      "attributes": []
    },
    "App": {
      "text": [],
      "attributes": []
    },
    "Dashboard": {
      "text": [
        "资本观察",
        "CNY",
        "录入资产",
        "已隐藏金额和资产视图",
        "正在读取资产数据…"
      ],
      "attributes": [
        {
          "name": "title",
          "source": "\"调节玻璃材质\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"调节玻璃材质\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{name as string}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "{hidden ? '显示金额' : '隐藏金额'}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"隐藏金额\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"关闭提示\"",
          "dynamic": false
        }
      ]
    },
    "toggleGlass": {
      "text": [],
      "attributes": []
    },
    "jump": {
      "text": [],
      "attributes": []
    },
    "Empty": {
      "text": [
        "第一期， 从这里开始",
        "让资产变化变得清晰。",
        "继续在 Numbers 维护表格。将截图粘贴到这里，",
        "核对日期和金额后，开始观察你的资本系统。",
        "粘贴第一张截图",
        "01 识别表格",
        "02 核对金额",
        "03 观察变化",
        "截图只需包含表头、日期和完整的资产行，无需截全历史。"
      ],
      "attributes": []
    },
    "TrendFrame": {
      "text": [],
      "attributes": []
    },
    "verify": {
      "text": [],
      "attributes": []
    },
    "Overview": {
      "text": [
        "资产总额",
        "单位：万元",
        "不定期快照 · 连线不代表期间实际走势",
        "预留超过来源余额，预算暂显示实际持有。请调整预留。",
        "目标与差额",
        "现金目标取",
        "与",
        "万元的较小值",
        "现金上限释放的目标比例分配给进取资产。",
        "资产",
        "分组",
        "当前金额",
        "较上期",
        "组合占比"
      ],
      "attributes": [
        {
          "name": "label",
          "source": "\"资产分布\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "{budget ? '资本预算口径 · 预留资金按部署目标归类' : '实际持有口径 · 按本期资产余额计算'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"本月资产变化\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "{month ? `基准 ${month.date}` : '缺少期初记录'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"年初至今变化\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "{year ? `基准 ${year.date}` : '缺少年初基准'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"估算投资损益\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "{att?.complete ? '较上期 · 已确认现金流' : '需确认区间现金流完整'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"本期观察\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "{`进取资产${a.sums.GROWTH < a.targets.GROWTH ? '低于' : '高于'}目标 ${Math.abs(((a.sums.GROWTH - a.targets.GROWTH) / Math.max(t, 1)) * 100).toFixed(2)} 个百分点`}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "{`组合每波动 1%，约为 ¥${yuan(t * 0.01, 0)}`}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "{att?.complete ? '本期现金流已核对' : '资产变化尚不能解释为投资收益'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"总资产趋势\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"万元\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"配置与目标\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"资产明细\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "{`${state.categories.filter((c) => latest.values[c.id] != null).length} 项`}",
          "dynamic": true
        },
        {
          "name": "label",
          "source": "{c.name + ' · 组合占比'}",
          "dynamic": true
        },
        {
          "name": "note",
          "source": "{latest.date + ' 资产快照'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"配置历史\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "{budget ? '按各日期有效预留计算' : '按实际持有金额计算'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"分项资产趋势\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"长期期望年收益\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"长期期望值，不代表未来一年实际收益\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"待部署资金\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"属于现有资产，不额外计入总额\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"现金目标\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "{`当前有效目标占比 ${pct(a.targets.CASH / Math.max(t, 1))}`}",
          "dynamic": true
        }
      ]
    },
    "Metric": {
      "text": [],
      "attributes": []
    },
    "Section": {
      "text": [],
      "attributes": []
    },
    "Toggle": {
      "text": [
        "当前持有",
        "资本预算",
        "资本蓝图"
      ],
      "attributes": []
    },
    "AllocationOrbit": {
      "text": [
        "资产分布",
        "3",
        "组"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{entries.map(({ g, ratio }) => `${groups[g].name} ${pct(ratio)}`).join('，')}",
          "dynamic": true
        }
      ]
    },
    "ProgressDial": {
      "text": [
        "0",
        "100%"
      ],
      "attributes": [
        {
          "name": "label",
          "source": "{title}",
          "dynamic": true
        },
        {
          "name": "note",
          "source": "{\n        value == null\n          ? '补齐相关参数后可计算进度。'\n          : value >= 1\n            ? '当前已达到该指标的 100% 参考线。长期假设不代表实际收益。'\n            : '按当前参数测算，长期假设不代表实际收益。'\n      }",
          "dynamic": true
        }
      ]
    },
    "AllocationBars": {
      "text": [
        "万",
        "目标",
        "万"
      ],
      "attributes": [
        {
          "name": "label",
          "source": "{groups[g].name + ' · 配置进度'}",
          "dynamic": true
        },
        {
          "name": "note",
          "source": "{\n              budget ? '资本预算口径 · 白色标记为目标占比' : '实际持有口径 · 白色标记为目标占比'\n            }",
          "dynamic": true
        }
      ]
    },
    "Insight": {
      "text": [],
      "attributes": []
    },
    "Records": {
      "text": [
        "资产快照",
        "现金流与归因",
        "记录现金流",
        "记录日期",
        "总资产",
        "较上期变化",
        "稳健 / 进取 / 现金",
        "备注",
        "操作",
        "¥",
        "编辑",
        "补充记录（不计入总资产）",
        "查看来源截图 ↗",
        "未找到与“",
        "”匹配的记录",
        "清空搜索",
        "期初",
        "选择",
        "期末",
        "选择",
        "日期",
        "类型",
        "金额",
        "分类",
        "备注",
        "尚未记录现金流，历史资产变化不会自动认定为收益。"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"搜索日期或备注\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"搜索日期或备注\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{`删除 ${s.date}`}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"区间收益归因\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"区间为（期初日期，期末日期]。收入与支出按资产统计范围计算。\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"删除现金流\"",
          "dynamic": false
        }
      ]
    },
    "Waterfall": {
      "text": [
        "万"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"资产变化归因瀑布图\"",
          "dynamic": false
        }
      ]
    },
    "AllocationPage": {
      "text": [
        "先录入一期资产，开始观察配置。",
        "预留超过余额，请更新预留；当前预算图暂按持有口径显示。",
        "新增预留",
        "生效日期",
        "来源",
        "计划投向",
        "当前预留",
        "备注",
        "¥",
        "校准剩余预留",
        "·",
        "，可用 ¥",
        "，需 ¥",
        "尚无待部署资金。预留会同时保留来源、投向和生效日期。",
        "资产",
        "管理分组",
        "当前金额",
        "总资产占比"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"目标口径\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"当前持有配置\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"资本预算配置\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "{'剩余预留 ¥'+yuan(report.remainingFen)+' · 快照后已执行 ¥'+yuan(report.pendingFen)}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"待部署资金\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "{'快照 '+s.date+' · 预算截至 '+report.asOf+' · 账本 '+report.ledgerRevision+' · 策略 '+actual.policyDate}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"分项配置\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"管理分组不等同于精确的底层风险暴露\"",
          "dynamic": false
        }
      ]
    },
    "LivingReserve": {
      "text": [
        "静态生活储备",
        "年",
        "可支配资产（不含公积金）¥",
        "÷ 年度生活支出 ¥",
        "未计收益和通胀，不代表安全退休年限。"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"静态生活储备\"",
          "dynamic": false
        }
      ]
    },
    "Fire": {
      "text": [
        "长期期望值不是现金到账预测。生活覆盖使用含公积金的总资产与情景提取率，和预期收益分开计算。",
        "生效日期",
        "奖金单独保存，当前固定劳动流入替代指标不包含奖金。空白表示未配置，不代表零。",
        "（年化 %）",
        "保存参数版本"
      ],
      "attributes": [
        {
          "name": "title",
          "source": "{title as string}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"可支配投资资产\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"按下方纳入范围计算\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"长期期望年收益\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"需为所有有余额资产设置收益假设\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"长期期望月均值\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"不是每月到账收入\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"FIRE 参数\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"参数按生效日期保存。历史页面使用当时有效的参数。\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"待配置\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"各类资产长期预期收益\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"当前版本的基准情景；参数不是收益承诺。\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"待配置\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"可支配资产范围\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"默认排除公积金；可按实际提款与变现限制调整。范围设置用于当前 FIRE 分析。\"",
          "dynamic": false
        }
      ]
    },
    "DataSettings": {
      "text": [
        "完整备份 / JSON 导出",
        "导出资产 CSV",
        "恢复完整备份",
        "备份下载后建议另存一份到其他磁盘。同一磁盘上的备份不能防止设备损坏导致的数据丢失。",
        "生效日期",
        "稳健目标 %",
        "现金目标 %",
        "现金上限（元）",
        "保存目标版本",
        "分类名称",
        "管理分组",
        "新增分类",
        "·"
      ],
      "attributes": [
        {
          "name": "title",
          "source": "\"数据与备份\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "{\n            hosted\n              ? '数据保存在私有云端，每次修改保留历史版本。JSON 导出包含完整记录与历史参数；来源截图保留在原设备。'\n              : '数据库与原图保存在此项目的 data 目录，备份包含已保存记录的截图与历史参数。'\n          }",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"配置目标版本\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"现金目标取比例金额和上限中的较小值，剩余目标归进取。\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"资产分类\"",
          "dynamic": false
        },
        {
          "name": "subtitle",
          "source": "\"新增分类后，未来录入需填写该分类；既有历史不补造余额。\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"例如：其他基金\"",
          "dynamic": false
        }
      ]
    },
    "Modal": {
      "text": [
        "资产记录 / 核对"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{title}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"关闭窗口\"",
          "dynamic": false
        }
      ]
    },
    "ImportModal": {
      "text": [
        "截图识别",
        "表格 / CSV",
        "手动填写",
        "截图在当前浏览器内识别，不上传原图。核对后仅保存数据；原图保留到本次窗口关闭。",
        "也可以拖入图片，或点击选择 · PNG / JPEG · 不上传云端",
        "选择截图",
        "载入你已提供的 Numbers 截图",
        "解析表格",
        "选择 CSV",
        "字段映射（列名不一致时调整）",
        "自动匹配",
        "按映射重新解析",
        "期记录",
        "·",
        "!",
        "打开原图放大核对",
        "手动 / 表格录入",
        "请对照原始表格核对",
        "只有下方选中的日期会保存。截图未出现的历史记录保持不变。",
        "记录日期",
        "资产分类",
        "金额（人民币元）",
        "●",
        "截图 / 原表总计（用于校验）",
        "补充记录（不计入总资产）",
        "以下两项选填，仅作明细或原币金额记录，不重复计入总资产。",
        "有",
        "项需要修正，点击可定位",
        "：",
        "项识别提示，需人工核对",
        "本期备注",
        "所选日期已有记录，我已核对差异并同意替换对应日期",
        "我已逐项核对所选",
        "期的日期、金额和合计",
        "取消"
      ],
      "attributes": [
        {
          "name": "title",
          "source": "{editing ? '核对并编辑资产' : '录入资产快照'}",
          "dynamic": true
        },
        {
          "name": "placeholder",
          "source": "\"粘贴含表头的 Numbers 表格，或 CSV 文本\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"核对日期\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"此项识别不确定，请对照原图\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"需填写\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"可留空，核对分项合计后勾选确认\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"补充记录（不计入总资产）\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"可留空\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"记录本期操作、观察或重要事件\"",
          "dynamic": false
        }
      ]
    },
    "FlowModal": {
      "text": [
        "日期",
        "类型",
        "外部收入",
        "外部支出",
        "内部转账",
        "金额（元）",
        "分类",
        "备注",
        "纳入统计的账户之间转账不影响投资损益。信用卡消费和还款请避免重复记录。",
        "保存现金流"
      ],
      "attributes": [
        {
          "name": "title",
          "source": "\"记录现金流\"",
          "dynamic": false
        }
      ]
    },
    "ReserveModal": {
      "text": [
        "生效日期",
        "预留金额（元）",
        "来源",
        "计划投向",
        "美股宽基共享（标普与纳指）",
        "沪深300",
        "黄金",
        "到期日期（可选）",
        "计划备注",
        "确认手动买入后自动扣减对应预留。定投不占用，卖出不恢复。",
        "保存预留"
      ],
      "attributes": [
        {
          "name": "title",
          "source": "\"新增待部署资金\"",
          "dynamic": false
        }
      ]
    },
    "Stat": {
      "text": [],
      "attributes": []
    },
    "Panel": {
      "text": [
        "口径"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{`${title}口径`}",
          "dynamic": true
        }
      ]
    },
    "useLocal": {
      "text": [],
      "attributes": []
    },
    "ActiveAccount": {
      "text": [
        "美股账户 · CNY",
        "· 人民币余额，未剔除汇率与资金进出",
        "此区间暂无账户记录。",
        "停止外部入金日期",
        "我确认此日期至最新账户快照没有外部入金",
        "关于「如果当初全买了标普」",
        "当前缺少同币种标普回报序列及完整账户入出金。这里只展示余额走势，不生成基准曲线、超额收益或本金翻倍结论。后续比较须统一起点、币种、股息和费用口径。",
        "这个账户的兴趣与体验价值无法仅用超额收益衡量。"
      ],
      "attributes": [
        {
          "name": "label",
          "source": "\"账户占总金融资产\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"同日资产口径\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"账户现金 / 已投资金额 · USD\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"现有快照未拆分\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"账户价值历史\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"人民币口径 · 余额走势，不是投资收益曲线；汇率与外部资金进出尚未剔除。\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"美股账户人民币余额历史曲线，单位万元\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"当前距已记录峰值\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "{last ? `金额差距 ${amount(h.peak - last.value)}` : undefined}",
          "dynamic": true
        },
        {
          "name": "label",
          "source": "\"历史快照观察最大回撤\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "\"含资金进出影响，不代表盘中或净收益回撤\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"已记录账户峰值\"",
          "dynamic": false
        },
        {
          "name": "note",
          "source": "{h.peakDate || '暂无峰值日期'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"交易资本独立性\"",
          "dynamic": false
        }
      ]
    },
    "Choices": {
      "text": [],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{label}",
          "dynamic": true
        }
      ]
    },
    "RollingTotal": {
      "text": [],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{formatted}",
          "dynamic": true
        }
      ]
    },
    "roll": {
      "text": [],
      "attributes": []
    },
    "Stage": {
      "text": [
        "等值体量 · 二维视图",
        "·",
        "目标",
        "正在准备桌面…"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"等值百元纸币三维场景，拖动旋转，滚轮或双指缩放，双击复位，方向键旋转，加减键缩放，0 键复位\"",
          "dynamic": false
        }
      ]
    },
    "Vault": {
      "text": [
        "整叠 · 余",
        "约",
        "张 · 单列",
        "m",
        "kg ·",
        "L",
        "按",
        "×",
        "cm 桌面折算，纸叠占地",
        "%（不计间隙）",
        "约",
        "叠 ·",
        "kg ·",
        "L",
        "·",
        "全部资产",
        "·",
        "×",
        "备注",
        "目标",
        "请在资本蓝图设置目标",
        "资产口径",
        "现金布局",
        "镜头模式",
        "场景参照物",
        "渲染质量",
        "详细物理指标 ·",
        "回放选项",
        "恢复视角",
        "近看纸张",
        "拖动旋转，双指或滚轮缩放，双击复位。点击现金查看详情。",
        "回放布局",
        "固定起点对比",
        "余额变化含资金进出，不等同于投资损益。",
        "·"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"私人金库\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"退出全屏\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"金库设置\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"金库设置\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"拆分层级\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"资产选择\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{playing ? '暂停' : idx === last ? '重播' : '播放'}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"历史时间轴\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"模拟对照\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"上一期\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"选择历史日期\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"下一期\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"金库模式\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{panel}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"关闭面板\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"资产口径\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"现金布局\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"镜头模式\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"场景参照物\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"渲染质量\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"时间范围\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"播放速度\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"回放布局\"",
          "dynamic": false
        }
      ]
    },
    "exit": {
      "text": [],
      "attributes": []
    },
    "seek": {
      "text": [],
      "attributes": []
    },
    "changeMode": {
      "text": [],
      "attributes": []
    },
    "description": {
      "text": [],
      "attributes": []
    },
    "diff": {
      "text": [],
      "attributes": []
    },
    "Progress": {
      "text": [
        "目标",
        "当前占比",
        "· 远期占比",
        "%",
        "明细",
        "完成度较上期，单位为百分点 · 两期均按 V",
        "已明确分配",
        "· 区间可变",
        "· 待细分"
      ],
      "attributes": []
    },
    "row": {
      "text": [],
      "attributes": []
    },
    "changes": {
      "text": [],
      "attributes": []
    },
    "Comparison": {
      "text": [
        "仅规划变化，实际资产未变。",
        "规划项"
      ],
      "attributes": []
    },
    "Numeric": {
      "text": [],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{name}",
          "dynamic": true
        },
        {
          "name": "placeholder",
          "source": "{optional ? '估值可留空' : '必填'}",
          "dynamic": true
        }
      ]
    },
    "Editor": {
      "text": [
        "取消",
        "确认后将归档「",
        "」，历史版本仍可查看。",
        "返回编辑",
        "确认生效",
        "沿用原规划，可重新分配子项。确认生效时归档上一阶段。",
        "清空子项目标",
        "蓝图名称",
        "总目标（万元）",
        "生效日期",
        "占比（%）",
        "年净增量（万元）",
        "调整原因（可选）",
        "比例和区间均占蓝图总额。固定金额与估值单位为元。估值不产生补仓要求，区间按下限计入明确分配。",
        "已明确",
        "· 区间可变",
        "· 待分配",
        "上限合计超出预算，实际分配时需在区间内取舍。",
        "至",
        "版本已更新，当前输入仍在。",
        "重新对比",
        "保存草稿",
        "预览并生效",
        "仅支持今天生效，请更新日期。"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{i.name + '目标模式'}",
          "dynamic": true
        }
      ]
    },
    "patch": {
      "text": [],
      "attributes": []
    },
    "update": {
      "text": [],
      "attributes": []
    },
    "write": {
      "text": [],
      "attributes": []
    },
    "Simulator": {
      "text": [
        "快照已更新，原模拟不再可用。",
        "重置模拟",
        "假设交易",
        "重置模拟",
        "按添加顺序计算，离开页面清空。当前现金上限",
        "· 远期现金",
        "，均不限制转出。",
        "资金来源或情景",
        "新增收入",
        "·",
        "市场涨跌",
        "三大宽基分配",
        "权重",
        "按单点目标分配",
        "仅模拟新增仓位",
        "添加假设",
        ".",
        "→",
        "·",
        "删除",
        "新增收入",
        "内部调仓",
        "市场变化",
        "指标",
        "模拟前",
        "模拟后",
        "占比",
        "· 当前预算偏差",
        "远期",
        "·",
        "年净增量",
        "按每年",
        "优先回补现金 ·",
        "· 距目标",
        "· 模拟年支出覆盖"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{market ? '涨跌幅' : '模拟金额'}",
          "dynamic": true
        },
        {
          "name": "label",
          "source": "\"模拟年净增量\"",
          "dynamic": false
        }
      ]
    },
    "apply": {
      "text": [],
      "attributes": []
    },
    "add": {
      "text": [],
      "attributes": []
    },
    "Blueprint": {
      "text": [
        "资本蓝图",
        "生效",
        "· 快照",
        "版本历史",
        "返回生效版",
        "编辑规划",
        "版本历史 · 只读",
        "返回生效版",
        "历史覆盖自",
        "起。同日快照采用当天最后一版。",
        "·",
        "起 ·",
        "·",
        "·",
        "查看",
        "基于此版新建",
        "归档并开启新蓝图",
        "版本对比",
        "草稿 ·",
        "继续编辑",
        "丢弃草稿",
        "设定下一阶段的资产目标",
        "可从示例开始，确认前不会生效。",
        "创建首份蓝图",
        "总金融资产",
        "远期目标",
        "· 年净增",
        "按固定年净增量估算，不另计投资收益。",
        "暂无资产快照，保存快照后可查看完成度和模拟。"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{j ? '对比版本' : '基准版本'}",
          "dynamic": true
        },
        {
          "name": "label",
          "source": "\"蓝图视图\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"资产快照\"",
          "dynamic": false
        }
      ]
    },
    "reset": {
      "text": [],
      "attributes": []
    },
    "begin": {
      "text": [],
      "attributes": []
    },
    "save": {
      "text": [],
      "attributes": []
    },
    "history": {
      "text": [],
      "attributes": []
    },
    "TargetVault": {
      "text": [
        "规划值 · V",
        "·",
        "· 没有可展示的单点金额"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"规划资产\"",
          "dynamic": false
        }
      ]
    },
    "Meter": {
      "text": [],
      "attributes": []
    },
    "NoPlan": {
      "text": [
        "创建首份蓝图"
      ],
      "attributes": []
    },
    "MiniPlan": {
      "text": [],
      "attributes": []
    },
    "LongTargets": {
      "text": [
        "前往蓝图编辑",
        "· 人民币元 · 远期目标独立于当前预算"
      ],
      "attributes": []
    },
    "PlanTrend": {
      "text": [
        "建设进度趋势",
        "· 完成度 %",
        "·",
        "% · 实际总额",
        "·",
        "此口径暂无可计算快照。",
        "无生效版本、缺少单点目标或无法拆分时留空。目标变动也会改变完成度。"
      ],
      "attributes": [
        {
          "name": "label",
          "source": "\"历史口径\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"完成度指标\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "{c.reason}",
          "dynamic": true
        }
      ]
    },
    "FirePreview": {
      "text": [
        "蓝图达成后",
        "查看蓝图",
        "蓝图达成后",
        "查看资本蓝图",
        "· 采用",
        "的 FIRE 参数",
        "指标",
        "当前",
        "蓝图达成后",
        "年支出覆盖率按总资产计算，FIRE 完成度按可投资资产计算。两者均按情景提取率与年支出折算，预期收益单列。",
        "当前缺项 ·",
        "规划情景缺项 ·",
        "。无法确定的指标留空。"
      ],
      "attributes": []
    },
    "PlanLedger": {
      "text": [
        "月度净投入 ·",
        "资产",
        "净投入",
        "占远期目标",
        "¥",
        "已确认人民币记录覆盖",
        "，缺失月份不推断为零。买入减卖出，持仓完成度以快照为准。",
        "没有已确认的人民币记录，历史覆盖区间未知。"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"投入月份\"",
          "dynamic": false
        }
      ]
    },
    "NetAmount": {
      "text": [
        "—"
      ],
      "attributes": [
        {
          "name": "title",
          "source": "{`买入 ¥${money(buyMinor)}，卖出 ¥${money(sellMinor)}；净额 = 买入 − 卖出`}",
          "dynamic": true
        }
      ]
    },
    "Window": {
      "text": [],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{title}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"关闭窗口\"",
          "dynamic": false
        }
      ]
    },
    "AssetPicker": {
      "text": [],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"分类\"",
          "dynamic": false
        }
      ]
    },
    "ExecutionPanel": {
      "text": [
        "记一笔",
        "新建定投计划",
        "管理定投计划",
        "记录日期",
        "当日净额",
        "操作",
        "笔旧记录未计入",
        "·",
        "笔",
        "·",
        "预留",
        "· ¥",
        "交易",
        "编辑",
        "删除",
        "金额（人民币元）",
        "日期",
        "取消",
        "保存后按频率自动记账；开始日期早于今天时，会补齐这段时间的记录。",
        "每次金额（人民币元）",
        "频率",
        "开始日期",
        "结束日期（可不填）",
        "国内放假调休日历已核对至",
        "，超出覆盖年份的日期暂停自动记账。",
        "取消",
        "新建计划",
        "还没有定投计划",
        "已结束的计划（",
        "）",
        "自动记账规则",
        "买入记录按计划自动生成，可在记录明细中修改或删除。",
        "周一至周五跳过国内节假日，周末调休也不记账。",
        "按周或按月定投，遇国内休息日或当月无对应日期时跳过，不补扣。",
        "国内放假调休日历截至",
        "。"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"搜索记录日期\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"搜索日期\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{`${d.date} 明细，${d.entries.length} 笔`}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "{entry.id ? '编辑记录' : '记一笔'}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"买入或卖出\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"金额（人民币元）\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "{plan.id ? '编辑定投计划' : '新建定投计划'}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "\"管理定投计划\"",
          "dynamic": false
        }
      ]
    },
    "read": {
      "text": [],
      "attributes": []
    },
    "command": {
      "text": [],
      "attributes": []
    },
    "close": {
      "text": [],
      "attributes": []
    },
    "newEntry": {
      "text": [],
      "attributes": []
    },
    "edit": {
      "text": [],
      "attributes": []
    },
    "renderPlan": {
      "text": [
        "每次",
        "自动记账自",
        "外币旧计划不自动换算，请新建人民币计划。",
        "编辑",
        "结束"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{`${names[account.asset]}，${amount}，${status}，${v.startDate} 起`}",
          "dynamic": true
        }
      ]
    },
    "usage": {
      "text": [],
      "attributes": []
    },
    "BudgetTrace": {
      "text": [
        "核查与扣减明细 ·",
        "笔预留",
        "·",
        "·",
        "·",
        "→",
        "¥",
        "·",
        "¥",
        "·",
        "·",
        "·",
        "·"
      ],
      "attributes": []
    },
    "History": {
      "text": [
        "·",
        "·",
        "至",
        "全部",
        "参考汇率",
        "（",
        "）",
        "·",
        "收盘至",
        "·",
        "→",
        "点 （",
        "）",
        "显示早期试算（虚线）",
        "· 转入 ¥",
        "· 新增投入 ¥",
        "市场价格",
        "固定汇率成本",
        "区间累计投入 ¥",
        "·",
        "行情",
        "· 成本",
        "固定汇率成本",
        "· 早期试算",
        "较初始",
        "手动 ¥",
        "· 定投 ¥",
        "卖出 ¥",
        "· 转入 ¥",
        "转出 ¥",
        "·",
        "累计投入 ¥",
        "汇率",
        "·",
        "所选区间内没有记录",
        "实心为手动，空心为定投。缺少历史依据处留空。",
        "逐日计价依据与投入",
        "·",
        "· 买 ¥",
        "· 卖 ¥",
        "·",
        "转出 ¥",
        "·",
        "转入 ¥",
        "·",
        "本金 ¥",
        "· 等效份额",
        "· 行情",
        "· 成本",
        "·",
        "· 固定汇率成本",
        "· 试算",
        "·",
        "汇率来源"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"区间开始\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"区间结束\"",
          "dynamic": false
        }
      ]
    },
    "Positions": {
      "text": [
        "持仓成本",
        "账本",
        "· 行情",
        "正在核对持仓成本…",
        "长期资产",
        "成本起点",
        "当前等效成本",
        "成本变化",
        "远期进度",
        "·",
        "收盘 · 固定汇率",
        "区间变化 · 固定汇率",
        "黄金起点含推算定投",
        "笔，合计 ¥",
        "，仅供比较",
        "指数以点计，黄金以元/克计。等效估计存在跟踪误差。进度按实际快照计算，预留不计入。",
        "校准与历史版本",
        "标的",
        "快照日",
        "计价日",
        "剩余本金（元）",
        "基准收盘价",
        "美股汇率",
        "本轮初始（可选）",
        "保存新校准",
        "校准卖出比例或关联跨渠道转仓",
        "卖出记录",
        "¥",
        "售出比例（%）",
        "全额转仓配对",
        "普通卖出，按比例校准",
        "¥",
        "仅确认同标的转仓时配对。转仓本金延续，超出部分计入新增买入。",
        "保存关联校准",
        "V",
        "·",
        "·"
      ],
      "attributes": []
    },
    "GlassBackground": {
      "text": [],
      "attributes": []
    },
    "preview": {
      "text": [],
      "attributes": []
    },
    "TiltControl": {
      "text": [],
      "attributes": []
    },
    "toggle": {
      "text": [],
      "attributes": []
    },
    "GlassSettings": {
      "text": [
        "玻璃材质",
        "实时预览 · 仅保存在此设备",
        "恢复默认",
        "系统已开启减少动态效果",
        "确认保存",
        "取消",
        "自定义",
        "保存方案",
        "当前使用基础玻璃，仅支持调整模糊。",
        "系统已开启减少透明度，玻璃效果已暂停。"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"玻璃材质\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"关闭调节面板\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"调节分组\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{name}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"方案名称\"",
          "dynamic": false
        },
        {
          "name": "placeholder",
          "source": "\"方案名称\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"玻璃方案\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"预设\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"我的方案\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"对比打开面板时的参数\"",
          "dynamic": false
        }
      ]
    },
    "escape": {
      "text": [],
      "attributes": []
    },
    "move": {
      "text": [],
      "attributes": []
    },
    "GlassLens": {
      "text": [],
      "attributes": []
    },
    "DataHint": {
      "text": [],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{`${label}，查看详情`}",
          "dynamic": true
        }
      ]
    },
    "readAverage": {
      "text": [],
      "attributes": []
    },
    "ShelfSettings": {
      "text": [
        "数字收藏库",
        "假设游戏均价（元）",
        "保存均价"
      ],
      "attributes": []
    },
    "Quote": {
      "text": [
        "−",
        "%"
      ],
      "attributes": []
    },
    "GameShelf": {
      "text": [
        "Steam · 国区",
        "封面未能加载 · 重试",
        "正在加载游戏封面…",
        "数字收藏库",
        "相当于",
        "款 Steam 游戏",
        "总资产",
        "≈",
        "款游戏",
        "本期",
        "款游戏",
        "按 ¥",
        "/ 款换算",
        "资产分析"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "{current.name + '，在新标签页打开 Steam 商店'}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"数字收藏库\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{`Steam 游戏封面，${current?.name ?? ''}，左右键浏览，空格暂停或继续，${full ? '回车打开商店' : '回车固定，Tab 前往商店链接，Esc 退出'}`}",
          "dynamic": true
        },
        {
          "name": "title",
          "source": "{'按每款游戏 ' + average / 100 + ' 元的假设均价换算。'}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"返回资产总览\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"上一款\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "{paused ? '继续推进' : '暂停推进'}",
          "dynamic": true
        },
        {
          "name": "aria-label",
          "source": "\"下一款\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"展开数字收藏库\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"展开数字收藏库\"",
          "dynamic": false
        }
      ]
    }
  }
} as const;
