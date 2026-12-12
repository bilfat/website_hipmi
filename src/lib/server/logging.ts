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
 * Insert an immutable audit trail entry into `public.audit_logs`.
 * Throws if the database write fails so privileged mutations never proceed silently without an audit record.
 */
export async function recordAuditLog(
  input: RecordAuditLogInput,
): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("audit_logs").insert({
    actor_id: input.actorId || null,
    actor_name: input.actorName,
    action: input.action,
    resource_type: input.resourceType,
    resource_id: input.resourceId,
    before_state: normalizeJsonbState(input.beforeState),
    after_state: normalizeJsonbState(input.afterState),
  });

  if (error) {
    console.error("[logging] Failed to insert audit log:", error.message);
    throw new Error(`Failed to record audit log: ${error.message}`);
  }
}

/**
 * Record a non-critical operational activity log entry into `public.activity_logs`.
 * Failures are logged via `console.error` without breaking the primary workflow.
 */
export async function recordActivityLog(
  input: RecordActivityLogInput,
): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("activity_logs").insert({
      actor_user_id: input.actorUserId ?? null,
      actor_name: input.actorName,
      action: input.action,
      target: input.target,
      module: input.module,
      project_id: input.projectId ?? null,
    });

    if (error) {
      console.error("[logging] Failed to insert activity log:", error.message);
    }
  } catch (err) {
    console.error("[logging] Unexpected activity log error:", err);
  }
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
