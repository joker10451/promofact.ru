import { getStores } from "@/lib/perfluence";
import { projectSearchStores } from "@/lib/searchIndex";

export const dynamic = "force-dynamic";

export async function GET() {
  // Same active public catalogue as /api/search, deliberately no offer data.
  return Response.json({ stores: projectSearchStores(await getStores()) }, {
    headers: { "Cache-Control": "private, max-age=60" },
  });
}
