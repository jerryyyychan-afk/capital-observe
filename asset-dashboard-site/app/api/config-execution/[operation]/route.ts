import { combined, report } from "../../../../lib/portfolio";
import { owner, read, runtime } from "../../../../lib/server";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { executionAPI } from "../../../../shared/server/execution-service";
import {
  ExecutionRepository,
  type SQLDatabase,
} from "../../../../shared/server/execution-repository";
export const dynamic = "force-dynamic";
async function handle(
  req: Request,
  context: { params: Promise<{ operation: string }> },
) {
  const { operation } = await context.params;
  const response = await executionAPI(req, operation, {
    authorize: owner,
    actor: async () => {
      const user = await getChatGPTUser();
      return user?.email ?? "unknown";
    },
    repo: new ExecutionRepository(runtime.DB as unknown as SQLDatabase),
    capital: read,
    synchronize: true,
    budget: async (e) => (await combined(undefined, e)).c?.state.budget,
  });
  if (req.method === "POST" && response.ok && operation === "commands") {
    try {
      await report(await combined(), true);
    } catch {
      response.headers.set("X-Cost-Projection", "pending");
    }
  }
  return response;
}
export const GET = handle;
export const POST = handle;
