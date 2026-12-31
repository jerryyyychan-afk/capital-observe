import {battleCall} from "../../lib/battleBoard";
import {
  readExecution,
  writeExecution,
} from "../../shared/server/execution-mcp";
import { getChatGPTUser } from "../chatgpt-auth";
import { owner } from "../../lib/server";
import { combined, report } from "../../lib/portfolio";
import { summary } from "../../lib/metrics";
import { handleMcp } from "../../shared/server/mcp";
import {battleBook} from "../../lib/battle";
export const dynamic = "force-dynamic";
export function POST(req: Request) {
  const repo = battleBook("chat");
  let pending: ReturnType<typeof combined> | undefined;
  const current = (end?: string) => (pending ??= combined(end));
  return handleMcp(req, {
    authorize: owner,
    battle: battleCall,
    read: async (end) => (await current(end)).c,
    summary,
    positions: async (args) => {
      const r = await report(await current(args.as_of));
      return {
        ...r,
        calibrations: r.calibrations.filter(
          (x) => !args.asset || args.asset === x.value.asset,
        ),
        positions: r.positions
          .filter((p) => !args.asset || args.asset === p.asset)
          .map(({ rows, ...p }) => ({
            ...p,
            rows: args.include_history ? rows : rows.slice(-1),
          })),
      };
    },
    execution: async (args) => {
      const b = await current(args.to);
      const r = readExecution(b.e, args);
      const budget = b.c?.state.budget;
      const positions = await report(b)
        .then((r) => ({
          ...r,
          positions: r.positions.map(({ rows, ...p }) => ({
            ...p,
            rows: rows.slice(-1),
          })),
        }))
        .catch(() => null);
      return {
        ...r,
        positions,
        budget: budget && {
          asOf: b.date,
          ledgerRevision: b.e.revision,
          remainingFen: budget.remainingFen,
          pendingFen: budget.pendingFen,
          receipts: budget.receipts.filter((x) =>
            r.entries.some((t) => t.id === x.tradeId),
          ),
        },
      };
    },
    writeExecution: async (name, args) => {
      const user = await getChatGPTUser();
      const saved = await writeExecution(name, args, repo, user!.email);
      try {
        const b = await combined(),
          budget = b.c?.state.budget;
        const receipt = budget?.receipts.find(
          (r) => r.tradeId === saved.entry_id,
        );
        const costs = await report(b, true).catch(() => null);
        return {
          ...saved,
          ...(saved.entry_id && !saved.plan_id && saved.execution_status==='confirmed' ? {next_review:{entry_id:saved.entry_id,after_readback:'完成全部记账和回读后调用 claim_reviews，若有待办，按冻结资料评价后调用 seal_review，再回读 get_review。仅伙伴点评，不再提交交易。'}} : {}),
          budget: {
            receipt,
            remainingFen: budget?.remainingFen,
            ledgerRevision: b.e.revision,
          },
          costVersion: costs?.marketVersion ?? null,
        };
      } catch {
        return {
          ...saved,
          projectionStatus: "已保存，请重新读取预算，勿重复提交",
        };
      }
    },
  });
}
export function GET() {
  return new Response(null, {
    status: 405,
    headers: { Allow: "POST", "Cache-Control": "no-store" },
  });
}
