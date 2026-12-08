import { authFetch } from "./authFetch";
import type { RivalDetail, RivalsOverview } from "../types/rivals";

export async function getRivals(): Promise<RivalsOverview> {
  const response = await authFetch("/rivals");
  if (!response.ok) throw new Error("backend_request_failed");
  return (await response.json()) as RivalsOverview;
}

export async function getRivalDetail(rivalId: string): Promise<RivalDetail> {
  const response = await authFetch(`/rivals/${encodeURIComponent(rivalId)}`);
  if (!response.ok) throw new Error(`rival_detail_failed_${response.status}`);
  return (await response.json()) as RivalDetail;
}
