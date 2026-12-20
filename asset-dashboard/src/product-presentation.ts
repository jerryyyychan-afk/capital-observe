// Generated from actual frontend source; run scripts/generate-product-presentation.mjs.
export const presentation = {
  "sourceHashes": {
    "src/App.tsx": "c44e46ee26e3a9a1c0d69008da55a4b93c51eea96082190722579673ced8fdde",
    "src/ActiveAccount.tsx": "996413520629f6233fc90d38aea88057b74f384a508037d0922654763e0c5791",
    "src/Vault.tsx": "2c6e2df0f4cc0141c6b19158c447ce95fc1402788932af9e17809c2b710438a0",
    "src/Blueprint.tsx": "2e14c9ff96bf3ee2d4a0f2ce3c5c59dc864852b1a027bc6a2be28d792eb8215c"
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
        "V1",
        "V3 测试",
        "资本观察",
        "CNY",
        "录入资产",
        "已隐藏金额和资产视图",
        "正在读取资产数据…"
      ],
      "attributes": [
        {
          "name": "aria-label",
          "source": "\"界面版本\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"财富具象化\"",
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
          "source": "\"关闭提示\"",
          "dynamic": false
        }
      ]
    },
    "version": {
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
    "Overview": {
      "text": [
        "(",
        ")",
        "较",
        "首期记录，等待下一次更新",
        "总资产",
        "CNY",
        "¥",
        ".",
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
          "name": "title",
          "source": "{prev!.date}",
          "dynamic": true
        },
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
          "name": "subtitle",
          "source": "{\n                v3 ? undefined : `现金目标取 ${pct(policy.cash)} 与 ${wan(policy.cap)} 万元的较小值`\n              }",
          "dynamic": true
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
        "资本预算"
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
        "更新剩余预留",
        "尚无待部署资金。预留会同时保留来源、投向和生效日期。",
        "资产",
        "管理分组",
        "当前金额",
        "总资产占比"
      ],
      "attributes": [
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
          "source": "\"含待部署资金\"",
          "dynamic": false
        },
        {
          "name": "title",
          "source": "\"待部署资金\"",
          "dynamic": false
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
        "计划备注",
        "预留仍属于实际现金。买入后请更新资产余额，并在配置页面更新剩余预留。",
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
        "总资产",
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
        "· 目标建设",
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
          "name": "title",
          "source": "\"打开私人金库\"",
          "dynamic": false
        },
        {
          "name": "aria-label",
          "source": "\"打开私人金库\"",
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
    "Editor": {
      "text": [
        "独立保存远期假设，不影响当前配置目标、FIRE 参数或交易账本。海外宽基按两项权重分配。",
        "保存远期规划",
        "取消"
      ],
      "attributes": []
    },
    "Meter": {
      "text": [],
      "attributes": []
    },
    "Blueprint": {
      "text": [
        "资产建设计划",
        "总金融资产 ·",
        "年增",
        "·",
        "按固定净增额线性估算，不单独计入投资回报。规划假设可编辑。",
        "目标",
        "占比",
        "· 目标",
        "较上期",
        "进取资产拆解"
      ],
      "attributes": [
        {
          "name": "label",
          "source": "\"建设计划视图\"",
          "dynamic": false
        }
      ]
    },
    "Simulator": {
      "text": [
        "（%）",
        "仅作情景试算，不会写入资产、交易或计划。存量转换保持总额不变，未来新增资金计入总额。",
        "资金来源",
        "模拟投入（万元）",
        "投入目标",
        "年新增净资产",
        "压力测试",
        "本次投入的同类原有仓位同步涨跌",
        "沪深 300 未能单列，既有部分留在板块基金中，不随压力测试变动。宽基进度仅计已知金额。",
        "资产",
        "当前",
        "模拟建仓后",
        "压力后",
        "目标",
        "现金回补",
        "个月",
        "假设全部年新增资金优先回补现金。",
        "低于备用现金参考",
        "，仍可模拟。",
        "新增仓位变化",
        "整体变化",
        "·",
        "压力后总资产",
        "FIRE 年支出覆盖",
        "压力后建设进度",
        "较建仓后",
        "个月"
      ],
      "attributes": [
        {
          "name": "label",
          "source": "\"快捷金额\"",
          "dynamic": false
        },
        {
          "name": "label",
          "source": "\"回撤情景\"",
          "dynamic": false
        }
      ]
    }
  }
} as const;
