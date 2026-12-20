import { createSupabaseAdminClient } from "./supabase";

export type NotificationCategory =
  | "correspondence"
  | "finance"
  | "event"
  | "task"
  | "lpj"
  | "cadre"
  | "cms"
  | "system";

export interface RecordAuditLogInput {
  actorId: string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState?: unknown;
  afterState?: unknown;
}

export interface RecordActivityLogInput {
  actorUserId?: string | null;
  actorName: string;
  action: string;
  target: string;
  module: string;
  projectId?: string | null;
}

export interface CreateUserNotificationInput {
  userId?: string | null;
  category: NotificationCategory;
  title: string;
  message: string;
  sourceRoute: string;
}

function normalizeJsonbState(value: unknown): unknown {
  if (value === undefined || value === null) {
    return null;
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

/**
 * Audit logs have been disabled and the `public.audit_logs` table dropped;
 * kept as a no-op helper only so legacy imports remain non-writing until removed.
 */
export async function recordAuditLog(
  _input: RecordAuditLogInput,
): Promise<void> {
  return;
}

/**
 * Activity logs have been disabled and the `public.activity_logs` table dropped;
 * kept as a no-op helper only so primary workflows never write to activity_logs.
 */
export async function recordActivityLog(
  _input: RecordActivityLogInput,
): Promise<void> {
  return;
}

/**
 * Create a non-critical in-app notification in `public.notifications`.
 * Failures are logged via `console.error` without breaking the primary workflow.
 */
export async function createUserNotification(
  input: CreateUserNotificationInput,
): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("notifications").insert({
      user_id: input.userId ?? null,
      category: input.category,
      title: input.title,
      message: input.message,
      source_route: input.sourceRoute || "/",
      is_read: false,
    });

    if (error) {
      console.error("[logging] Failed to create notification:", error.message);
    }
  } catch (err) {
    console.error("[logging] Unexpected notification error:", err);
  }
}
