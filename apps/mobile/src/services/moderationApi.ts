import { authFetch } from "./authFetch";

export type Blocked = {
  id: number;
  blocked_id: string;
  username: string | null;
  created_at: string;
};

export type ReportReason = "harassment" | "spam" | "cheating" | "inappropriate" | "other";

export async function blockUser(userId: string): Promise<void> {
  const response = await authFetch("/moderation/block", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
  if (!response.ok) throw new Error(`block_failed_${response.status}`);
}

export async function unblockUser(userId: string): Promise<void> {
  const response = await authFetch(`/moderation/block/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
  if (!response.ok && response.status !== 204) {
    throw new Error(`unblock_failed_${response.status}`);
  }
}

export async function listBlocks(): Promise<Blocked[]> {
  const response = await authFetch("/moderation/blocks");
  if (!response.ok) throw new Error(`blocks_list_failed_${response.status}`);
  const body = (await response.json()) as { items: Blocked[] };
  return body.items;
}

export async function reportUser(userId: string, reason: ReportReason, note?: string): Promise<void> {
  const response = await authFetch("/moderation/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, reason, note }),
  });
  if (!response.ok) throw new Error(`report_failed_${response.status}`);
}

// ---- admin -----------------------------------------------------------------

export type ReportStatus = "open" | "reviewed" | "dismissed";

export type AdminReport = {
  id: number;
  reporter_id: string;
  reporter_username: string;
  reported_id: string;
  reported_username: string;
  reason: string;
  note: string | null;
  status: ReportStatus;
  created_at: string;
};

export async function listAdminReports(status: ReportStatus | "all" = "open"): Promise<AdminReport[]> {
  const response = await authFetch(`/moderation/admin/reports?status=${encodeURIComponent(status)}`);
  if (!response.ok) throw new Error(`admin_reports_failed_${response.status}`);
  const body = (await response.json()) as { items: AdminReport[] };
  return body.items;
}

export async function updateAdminReport(reportId: number, status: ReportStatus): Promise<void> {
  const response = await authFetch(`/moderation/admin/reports/${reportId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!response.ok) throw new Error(`admin_update_failed_${response.status}`);
}

export async function banUserAsAdmin(userId: string): Promise<void> {
  const response = await authFetch(`/moderation/admin/users/${encodeURIComponent(userId)}/ban`, {
    method: "POST",
  });
  if (!response.ok && response.status !== 204) {
    throw new Error(`admin_ban_failed_${response.status}`);
  }
}

// ---- beta feedback --------------------------------------------------------

export type BetaFeedbackInput = {
  note: string;
  app_version?: string;
  platform?: string;
};

export async function submitBetaFeedback(input: BetaFeedbackInput): Promise<void> {
  const response = await authFetch("/moderation/beta-feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(`beta_feedback_failed_${response.status}`);
}
