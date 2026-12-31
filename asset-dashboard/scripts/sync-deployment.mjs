import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
execFileSync(process.execPath, [
  fileURLToPath(new URL('./generate-product-presentation.mjs', import.meta.url)),
]);
execFileSync(process.execPath, [
  fileURLToPath(new URL('./export-mcp-contract.ts', import.meta.url)),
]);
const root = fileURLToPath(new URL('../', import.meta.url));
const target = path.resolve(root, '../asset-dashboard-site');
for (const dir of ['src', 'server'])
  mkdirSync(path.join(target, 'shared', dir), { recursive: true });
for (const file of [
  'App.tsx',
  'research.ts','battle.ts','Battle.tsx','battle.css',
  'Vault.tsx',
  'GameShelf.tsx',
  'steamCatalog.ts',
  'shelfCanvas.ts',
  'shelfModel.ts',
  'Blueprint.tsx',
  'capitalPlan.ts',
  'PlanLinks.tsx',
  'blueprint.css',
  'wealth.ts',
  'vaultArt.ts',
  'vaultPaper.ts',
  'vaultDesk.ts',
  'vaultLens.ts',
  'vaultScene.ts',
  'vaultLayout.ts',
  'wealth.css',
  'ExecutionPanel.tsx',
  'execution.ts',
  'china-calendar.ts',
  'ActiveAccount.tsx',
  'capital-v2.ts',
  'v2-audit.ts',
  'v3-audit.ts','budget.ts','positions.ts','Positions.tsx',
  'product-presentation.ts',
  'next.css',
  'interactions.tsx',
  'glassOptics.ts',
  'domain.ts',
  'draft-validation.ts',
  'browser-ocr.ts',
  'ocr-boxes.ts',
  'tokens.css',
  'styles.css',
  'observatory.css',
  'prism.css',
]) {
  const content = readFileSync(path.join(root, 'src', file), 'utf8');
  writeFileSync(
    path.join(target, 'shared/src', file),
    file === 'App.tsx' ? "'use client';\n" + content : content,
  );
}
for (const file of [
  'import.ts',
  'steam.ts',
  'validation.ts',
  'mutations.ts',
  'mcp.ts',
  'execution-service.ts',
  'execution-repository.ts',
  'execution-mcp.ts',
])
  cpSync(path.join(root, 'server', file), path.join(target, 'shared/server', file));
for (const dir of ['fonts', 'materials', 'ocr'])
  cpSync(path.join(root, 'public', dir), path.join(target, 'public', dir), { recursive: true });
cpSync(path.join(root, 'UI_SPEC.md'), path.join(target, 'UI_SPEC.md'));
mkdirSync(path.join(target, 'docs'), { recursive: true });
for (const name of [
  'MCP_V2.md',
  'mcp-tools.schema.json','MARKET_RESEARCH.md',
  'CONFIG_EXECUTION.md',
  'execution-api.schema.json',
  'DAILY_EXECUTION_HANDOFF.md',
]) {
  if (existsSync(path.join(root, 'docs', name)))
    cpSync(path.join(root, 'docs', name), path.join(target, 'docs', name));
}
mkdirSync(path.join(target, 'shared/tests/helpers'), { recursive: true });
for (const name of [
  'wealth.test.ts',
  'capitalPlan.test.ts',
  'vault.test.ts',
  'glassOptics.test.ts',
  'shelf.test.ts',
  'execution.test.ts',
  'execution-mcp.test.ts',
  'mcp.test.ts','portfolio.test.ts','battle.test.ts','research.test.ts',
  'supplemental.test.ts',
])
  cpSync(path.join(root, 'tests', name), path.join(target, 'shared/tests', name));
writeFileSync(
  path.join(target, 'shared/tests/helpers/execution-db.ts'),
  readFileSync(path.join(root, 'tests/helpers/execution-db.ts'), 'utf8').replace(
    '../../../asset-dashboard-site/drizzle/',
    '../../../drizzle/',
  ),
);

console.log('Deployment synchronized from the canonical asset-dashboard UI, domain and assets.');
