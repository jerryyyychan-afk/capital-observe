import { writeFileSync } from 'node:fs';
import { tools } from '../server/mcp.ts';
import { AUDIT_VERSION } from '../src/v2-audit.ts';
const contract = {
  schemaVersion: AUDIT_VERSION,
  protocolVersions: ['2025-03-26', '2026-07-28'],
  tools,
  legacyDecodedContentSchema: {
    type: 'object',
    required: ['currency', 'amountUnit', 'syncedAt', 'data', 'interpretation'],
    properties: {
      currency: { const: 'CNY' },
      amountUnit: { const: 'fen (0.01 CNY)' },
      syncedAt: { type: ['string', 'null'] },
      data: { type: ['object', 'null'] },
      interpretation: { type: 'string' },
    },
  },
  note: 'read_capital 保持旧 content[text] JSON 格式，不额外声明 outputSchema。新增工具同时返回 content 和 structuredContent。',
};
writeFileSync(
  new URL('../docs/mcp-tools.schema.json', import.meta.url),
  JSON.stringify(contract, null, 2) + '\n',
);
