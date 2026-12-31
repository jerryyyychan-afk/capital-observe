import { battleCall } from "../../lib/battleBoard";
import {
  readExecution,
  writeExecution,
} from "../../shared/server/execution-mcp";
import { getChatGPTUser } from "../chatgpt-auth";
import { owner } from "../../lib/server";
import { combined, report } from "../../lib/portfolio";
import { summary } from "../../lib/metrics";
import { handleMcp } from "../../shared/server/mcp";
import { battleBook, nextReview } from "../../lib/battle";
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
      const next =
        saved.entry_id &&
        !saved.plan_id &&
        saved.execution_status === "confirmed"
          ? await nextReview(saved.entry_id, saved.revision).catch(() => null)
          : null;
      const recorded = {
        ...saved,
        recorded: true,
        ...(next ? { next_review: next } : {}),
      };
      try {
        const b = await combined(),
          budget = b.c?.state.budget;
        const receipt = budget?.receipts.find(
          (r) => r.tradeId === saved.entry_id,
        );
        const costs = await report(b, true).catch(() => null);
        return {
          ...recorded,
          budget: {
            receipt,
            remainingFen: budget?.remainingFen,
            ledgerRevision: b.e.revision,
          },
          costVersion: costs?.marketVersion ?? null,
        };
      } catch {
        return {
          ...recorded,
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
