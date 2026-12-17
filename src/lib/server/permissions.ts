import {
  AccountStatus,
  BaseRole,
  CadreStatus,
  ProjectOperationalStatus,
  SpecialServiceKey,
} from "@/types/domain";
import { createSupabaseAdminClient } from "./supabase";

export type LpjReviewerScope = "top_management" | "sekum" | "both";

export type ServerOrgRoleProfile =
  | "top_management"
  | "sekum"
  | "bendum"
  | "kabid"
  | "kakom"
  | "staff"
  | "project_manager"
  | "none";

export interface ServerCabinetAssignment {
  id: string;
  user_id: string;
  cabinet_id: string;
  master_position_id: string | null;
  base_role: BaseRole;
  position_title: string;
  field_id: string | null;
  compartment_id: string | null;
  status: "active" | "ended";
}

export interface PermissionAssignmentInput {
  id?: string;
  user_id?: string;
  cabinet_id: string;
  master_position_id?: string | null;
  base_role: BaseRole;
  position_title?: string;
  field_id?: string | null;
  compartment_id?: string | null;
  status?: "active" | "ended";
}

export interface PermissionProjectManagerInput {
  project_id: string;
  cabinet_id: string;
  compartment_id?: string | null;
  operational_status?: ProjectOperationalStatus | string;
  status?: "active" | "ended" | "revoked";
}

export interface PermissionServiceAssignmentInput {
  cabinet_id?: string;
  service_key: SpecialServiceKey;
  compartment_id: string;
  field_id?: string | null;
}

export interface PermissionCompartmentInput {
  id: string;
  cabinet_id?: string;
  field_id?: string | null;
}

export interface PermissionContextInput {
  userId: string;
  email?: string | null;
  accountStatus: AccountStatus;
  cadreStatus: CadreStatus;
  isSystemAdmin: boolean;
  activeCabinetId: string | null;
  assignments: PermissionAssignmentInput[];
  projectManagers: PermissionProjectManagerInput[];
  serviceAssignments: PermissionServiceAssignmentInput[];
  compartments?: PermissionCompartmentInput[];
  lpjReviewerScope?: LpjReviewerScope | null;
}

export interface ServerPermissions {
  userId: string;
  email: string | null;
  accountStatus: AccountStatus;
  cadreStatus: CadreStatus;
  isSystemAdmin: boolean;
  activeCabinetId: string | null;
  activeAssignments: ServerCabinetAssignment[];
  managedFieldId: string | null;
  managedFieldIds: string[];
  managedCompartmentId: string | null;
  managedCompartmentIds: string[];
  managedProjectIds: string[];
  assignedSpecialServices: SpecialServiceKey[];
  lpjReviewerScope: LpjReviewerScope;
  orgRoleProfile: ServerOrgRoleProfile;
  isPureProjectManager: boolean;
  isTopManagement: boolean;
  isSekum: boolean;
  isBendum: boolean;
  isKabid: boolean;
  isKakom: boolean;
  isStaff: boolean;
  canAccessPersonal: boolean;
  canAccessKeanggotaan: boolean;
  canAccessOrganization: boolean;
  canAccessWorkspace: boolean;
  canAccessAdmin: boolean;
  canManageCabinets: boolean;
  canAssignLeadership: boolean;
  canManageMasterPositions: boolean;
  canViewAuditLogs: boolean;
  canManageUsers: boolean;
  canManageLetters: boolean;
  canCreateLetter: boolean;
  canReviewLetter: boolean;
  canManageFinance: boolean;
  canCreateFundRequest: boolean;
  canApproveFundRequest: boolean;
  canDisburseFund: boolean;
  canManageEvents: boolean;
  canVerifyTicketPayment: boolean;
  canScanAttendance: boolean;
  canReviewMedpart: boolean;
  canPublishMedpart: boolean;
  canCreateContent: boolean;
  canPublishContent: boolean;
  canManageArticles: boolean;
  canManageAchievements: boolean;
  canManageCadres: boolean;
  canVerifyCadres: boolean;
  canManageBusinesses: boolean;
  canManagePartnerships: boolean;
  canReadSponsors: boolean;
  canReadPrivatePartnerPic: boolean;
  canManageFeedback: boolean;
  canReadFeedback: boolean;
  canReviewLPJ: boolean;
}

const SPECIAL_SERVICE_KEYS: readonly SpecialServiceKey[] = [
  "cadres",
  "achievements",
  "medpart",
  "articles",
  "feedback",
  "businesses",
  "companies",
];

const LEADERSHIP_ROLES: ReadonlySet<BaseRole> = new Set<BaseRole>([
  "ketum",
  "waketum",
  "sekjen",
  "sekum",
  "bendum",
  "kabid",
  "kakom",
]);

const STRUCTURAL_ROLES: ReadonlySet<BaseRole> = new Set<BaseRole>([
  ...LEADERSHIP_ROLES,
  "staff",
]);

function defaultErrorCodeForStatus(status: number, message: string): string {
  if (/^[A-Z][A-Z0-9_]+$/.test(message)) {
    return message;
  }
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 422:
      return "UNPROCESSABLE_ENTITY";
    case 429:
      return "TOO_MANY_REQUESTS";
    case 502:
      return "BAD_GATEWAY";
    case 503:
      return "SERVICE_UNAVAILABLE";
    default:
      return "API_ERROR";
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code ?? defaultErrorCodeForStatus(status, message);
    this.details = details;
  }
}

function normalizeLpjReviewerScope(
  scope?: LpjReviewerScope | string | null,
): LpjReviewerScope {
  if (scope === "top_management" || scope === "sekum" || scope === "both") {
    return scope;
  }
  return "both";
}

function dedupeStrings(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const val of values) {
    if (typeof val === "string" && val.length > 0 && !seen.has(val)) {
      seen.add(val);
      result.push(val);
    }
  }
  return result;
}

/**
 * Pure deterministic server-side permission resolver mirroring the Pure All-in-One
 * 7 Special Services model and Segregation of Duties invariants.
 */
export function computeServerPermissions(
  input: PermissionContextInput,
): ServerPermissions {
  const isAccountActive = input.accountStatus === "active";
  const lpjReviewerScope = normalizeLpjReviewerScope(input.lpjReviewerScope);

  if (!isAccountActive) {
    return {
      userId: input.userId,
      email: input.email ?? null,
      accountStatus: input.accountStatus,
      cadreStatus: input.cadreStatus,
      isSystemAdmin: false,
      activeCabinetId: input.activeCabinetId,
      activeAssignments: [],
      managedFieldId: null,
      managedFieldIds: [],
      managedCompartmentId: null,
      managedCompartmentIds: [],
      managedProjectIds: [],
      assignedSpecialServices: [],
      lpjReviewerScope,
      orgRoleProfile: "none",
      isPureProjectManager: false,
      isTopManagement: false,
      isSekum: false,
      isBendum: false,
      isKabid: false,
      isKakom: false,
      isStaff: false,
      canAccessPersonal: false,
      canAccessKeanggotaan: false,
      canAccessOrganization: false,
      canAccessWorkspace: false,
      canAccessAdmin: false,
      canManageCabinets: false,
      canAssignLeadership: false,
      canManageMasterPositions: false,
      canViewAuditLogs: false,
      canManageUsers: false,
      canManageLetters: false,
      canCreateLetter: false,
      canReviewLetter: false,
      canManageFinance: false,
      canCreateFundRequest: false,
      canApproveFundRequest: false,
      canDisburseFund: false,
      canManageEvents: false,
      canVerifyTicketPayment: false,
      canScanAttendance: false,
      canReviewMedpart: false,
      canPublishMedpart: false,
      canCreateContent: false,
      canPublishContent: false,
      canManageArticles: false,
      canManageAchievements: false,
      canManageCadres: false,
      canVerifyCadres: false,
      canManageBusinesses: false,
      canManagePartnerships: false,
      canReadSponsors: false,
      canReadPrivatePartnerPic: false,
      canManageFeedback: false,
      canReadFeedback: false,
      canReviewLPJ: false,
    };
  }

  const isVerifiedCadre = input.cadreStatus === "verified";
  const isSystemAdmin = Boolean(input.isSystemAdmin);

  const activeAssignments: ServerCabinetAssignment[] =
    input.activeCabinetId === null
      ? []
      : input.assignments
          .filter(
            (a) =>
              (a.user_id === undefined || a.user_id === input.userId) &&
              a.cabinet_id === input.activeCabinetId &&
              (a.status ?? "active") === "active",
          )
          .map((a) => ({
            id:
              a.id ??
              `${a.cabinet_id}:${a.base_role}:${a.compartment_id ?? a.field_id ?? "unit"}`,
            user_id: a.user_id ?? input.userId,
            cabinet_id: a.cabinet_id,
            master_position_id: a.master_position_id ?? null,
            base_role: a.base_role,
            position_title: a.position_title ?? a.base_role,
            field_id: a.field_id ?? null,
            compartment_id: a.compartment_id ?? null,
            status: "active",
          }));

  const activeRoles = new Set<BaseRole>(
    activeAssignments.map((a) => a.base_role),
  );
  const isTopManagement =
    activeRoles.has("ketum") ||
    activeRoles.has("waketum") ||
    activeRoles.has("sekjen");
  const isSekum = activeRoles.has("sekum");
  const isBendum = activeRoles.has("bendum");
  const isKabid = activeRoles.has("kabid");
  const isKakom = activeRoles.has("kakom");
  const isStaff = activeRoles.has("staff");

  const managedFieldIds = isKabid
    ? dedupeStrings(
        activeAssignments
          .filter((a) => a.base_role === "kabid")
          .map((a) => a.field_id),
      )
    : [];
  const managedFieldId = managedFieldIds[0] ?? null;

  const managedCompartmentIds = dedupeStrings(
    activeAssignments
      .filter((a) => a.base_role === "kakom" || a.base_role === "staff")
      .map((a) => a.compartment_id),
  );
  const managedCompartmentId = managedCompartmentIds[0] ?? null;

  const managedProjectIds =
    input.activeCabinetId === null
      ? []
      : dedupeStrings(
          input.projectManagers
            .filter(
              (pm) =>
                pm.cabinet_id === input.activeCabinetId &&
                (pm.status ?? "active") === "active" &&
                pm.operational_status !== "archived",
            )
            .map((pm) => pm.project_id),
        );

  const managedCompartmentSet = new Set(managedCompartmentIds);
  const managedFieldSet = new Set(managedFieldIds);
  const compartmentFieldMap = new Map<string, string>();
  for (const comp of input.compartments ?? []) {
    if (
      comp.field_id &&
      (comp.cabinet_id === undefined || comp.cabinet_id === input.activeCabinetId)
    ) {
      compartmentFieldMap.set(comp.id, comp.field_id);
    }
  }

  const assignedSpecialServices: SpecialServiceKey[] =
    input.activeCabinetId === null ||
    (managedCompartmentSet.size === 0 && (!isKabid || managedFieldSet.size === 0))
      ? []
      : SPECIAL_SERVICE_KEYS.filter((serviceKey) =>
          input.serviceAssignments.some((sa) => {
            if (sa.service_key !== serviceKey) return false;
            if (sa.cabinet_id !== undefined && sa.cabinet_id !== input.activeCabinetId) {
              return false;
            }
            if (managedCompartmentSet.has(sa.compartment_id)) {
              return true;
            }
            if (isKabid && managedFieldSet.size > 0) {
              const serviceFieldId =
                sa.field_id ?? compartmentFieldMap.get(sa.compartment_id) ?? null;
              if (serviceFieldId && managedFieldSet.has(serviceFieldId)) {
                return true;
              }
            }
            return false;
          }),
        );

  const assignedServiceSet = new Set<SpecialServiceKey>(
    assignedSpecialServices,
  );
  const ownsService = (key: SpecialServiceKey) => assignedServiceSet.has(key);

  const hasManagedProjects = managedProjectIds.length > 0;
  const hasStructuralAssignment =
    isTopManagement ||
    isSekum ||
    isBendum ||
    isKabid ||
    isKakom ||
    (isStaff && managedCompartmentIds.length > 0);
  const isPureProjectManager =
    !hasStructuralAssignment && !isSystemAdmin && hasManagedProjects;
  const hasWorkspace =
    managedFieldIds.length > 0 ||
    managedCompartmentIds.length > 0 ||
    hasManagedProjects;

  const canAccessPersonal = true;
  const canAccessKeanggotaan = isVerifiedCadre;
  const canAccessOrganization = hasStructuralAssignment || hasManagedProjects;
  const canAccessWorkspace = hasWorkspace;
  const canAccessAdmin = isSystemAdmin;

  let orgRoleProfile: ServerOrgRoleProfile = "none";
  if (isTopManagement) {
    orgRoleProfile = "top_management";
  } else if (isSekum) {
    orgRoleProfile = "sekum";
  } else if (isBendum) {
    orgRoleProfile = "bendum";
  } else if (isKabid) {
    orgRoleProfile = "kabid";
  } else if (isKakom) {
    orgRoleProfile = "kakom";
  } else if (isPureProjectManager) {
    orgRoleProfile = "project_manager";
  } else if (isStaff && canAccessOrganization) {
    orgRoleProfile = "staff";
  }

  const canReviewLPJ =
    !isBendum &&
    ((lpjReviewerScope === "top_management" && isTopManagement) ||
      (lpjReviewerScope === "sekum" && isSekum) ||
      (lpjReviewerScope === "both" && (isTopManagement || isSekum)));

  return {
    userId: input.userId,
    email: input.email ?? null,
    accountStatus: input.accountStatus,
    cadreStatus: input.cadreStatus,
    isSystemAdmin,
    activeCabinetId: input.activeCabinetId,
    activeAssignments,
    managedFieldId,
    managedFieldIds,
    managedCompartmentId,
    managedCompartmentIds,
    managedProjectIds,
    assignedSpecialServices,
    lpjReviewerScope,
    orgRoleProfile,
    isPureProjectManager,
    isTopManagement,
    isSekum,
    isBendum,
    isKabid,
    isKakom,
    isStaff,
    canAccessPersonal,
    canAccessKeanggotaan,
    canAccessOrganization,
    canAccessWorkspace,
    canAccessAdmin,
    canManageCabinets: isSystemAdmin,
    canAssignLeadership: isSystemAdmin,
    canManageMasterPositions: isSystemAdmin,
    canViewAuditLogs: isSystemAdmin,
    canManageUsers: isSystemAdmin,
    canManageLetters: isSekum,
    canCreateLetter:
      isKakom || isKabid || isStaff || hasManagedProjects,
    canReviewLetter: isSekum,
    canManageFinance: isBendum,
    canCreateFundRequest:
      isBendum || isKakom || isStaff || hasManagedProjects,
    canApproveFundRequest: isBendum,
    canDisburseFund: isBendum,
    canManageEvents:
      isKabid || isKakom || (isStaff && managedCompartmentIds.length > 0) || hasManagedProjects,
    canVerifyTicketPayment:
      !isBendum &&
      (isKabid || isKakom || (isStaff && managedCompartmentIds.length > 0) || hasManagedProjects),
    canScanAttendance:
      !isBendum &&
      (isKabid || isKakom || (isStaff && managedCompartmentIds.length > 0) || hasManagedProjects),
    canReviewMedpart: ownsService("medpart") || isSystemAdmin,
    canPublishMedpart: ownsService("medpart") || isSystemAdmin,
    canCreateContent:
      ownsService("articles") || ownsService("achievements") || isSystemAdmin,
    canPublishContent:
      ownsService("articles") || ownsService("achievements") || isSystemAdmin,
    canManageArticles: ownsService("articles") || isSystemAdmin,
    canManageAchievements: ownsService("achievements") || isSystemAdmin,
    canManageCadres: ownsService("cadres") || isSystemAdmin,
    canVerifyCadres: ownsService("cadres") || isSystemAdmin,
    canManageBusinesses: ownsService("businesses") || isSystemAdmin,
    canManagePartnerships: ownsService("companies") || isSystemAdmin,
    canReadSponsors:
      hasStructuralAssignment || hasManagedProjects || isSystemAdmin,
    canReadPrivatePartnerPic:
      ownsService("companies") || isTopManagement || isSystemAdmin,
    canManageFeedback: ownsService("feedback") || isSystemAdmin,
    canReadFeedback:
      ownsService("feedback") || isTopManagement || isSekum || isSystemAdmin,
    canReviewLPJ,
  };
}

interface JoinedProjectShape {
  id: string;
  cabinet_id: string;
  compartment_id: string | null;
  operational_status: ProjectOperationalStatus | string;
}

function extractJoinedProject(
  joined: JoinedProjectShape | JoinedProjectShape[] | null | undefined,
): JoinedProjectShape | null {
  if (!joined) return null;
  return Array.isArray(joined) ? (joined[0] ?? null) : joined;
}

function assertQueryOk<T>(
  label: string,
  result: { data: T; error: { message: string } | null },
): T {
  if (result.error) {
    throw new Error(`Failed to resolve ${label}: ${result.error.message}`);
  }
  return result.data;
}

/**
 * Load all permission inputs from Supabase in parallel and resolve server permissions.
 */
export async function resolveServerPermissions(
  userId: string,
): Promise<ServerPermissions> {
  const admin = createSupabaseAdminClient();

  // Newer databases return all permission inputs in one transaction and one
  // Data API request. Keep the legacy reads during a staged code/DB rollout.
  if (typeof admin.rpc === "function") {
    const contextResult = await admin.rpc(
      "get_permission_context",
      { p_user_id: userId },
    );
    const context = contextResult?.data;
    const contextError = contextResult?.error;
    if (!contextError && context && typeof context === "object" &&
        !Array.isArray(context) && "profile" in context && "assignments" in context) {
      const input = context as {
        cabinet?: { id: string } | null;
        profile?: {
          email?: string | null;
          account_status: AccountStatus;
          cadre_status: CadreStatus;
          is_system_admin: boolean;
        } | null;
        assignments?: PermissionAssignmentInput[];
        project_managers?: PermissionProjectManagerInput[];
        service_assignments?: PermissionServiceAssignmentInput[];
        compartments?: PermissionCompartmentInput[];
        policy?: { lpj_reviewer_scope?: LpjReviewerScope | null } | null;
      };
      const rpcAssignments = input.assignments ?? [];
      const rpcServices = input.service_assignments ?? [];
      let rpcCompartments = input.compartments;
      const rpcHasKabid = rpcAssignments.some(
        (a) => a.base_role === "kabid" && (a.status ?? "active") === "active",
      );
      if (
        rpcHasKabid &&
        input.cabinet?.id &&
        !rpcCompartments &&
        rpcServices.length > 0 &&
        !rpcServices.some((sa) => Boolean(sa.field_id))
      ) {
        const compRes = await admin
          .from("compartments")
          .select("id, cabinet_id, field_id")
          .eq("cabinet_id", input.cabinet.id);
        rpcCompartments = (assertQueryOk("compartments", compRes) ??
          []) as PermissionCompartmentInput[];
      }
      return computeServerPermissions({
        userId,
        email: input.profile?.email ?? null,
        accountStatus: input.profile?.account_status ?? "inactive",
        cadreStatus: input.profile?.cadre_status ?? "not_verified",
        isSystemAdmin: Boolean(input.profile?.is_system_admin),
        activeCabinetId: input.cabinet?.id ?? null,
        assignments: rpcAssignments,
        projectManagers: input.project_managers ?? [],
        serviceAssignments: rpcServices,
        compartments: rpcCompartments,
        lpjReviewerScope: input.policy?.lpj_reviewer_scope ?? "both",
      });
    }
    if (contextError && contextError.code !== "PGRST202") {
      throw new Error(`Failed to resolve permissions: ${contextError.message}`);
    }
  }

  const [
    cabinetRes,
    profileRes,
    assignmentsRes,
    projectManagersRes,
    serviceAssignmentsRes,
    policyRes,
  ] = await Promise.all([
    admin
      .from("cabinets")
      .select("id, status")
      .eq("status", "active")
      .maybeSingle(),
    admin
      .from("profiles")
      .select("id, email, account_status, cadre_status, is_system_admin")
      .eq("id", userId)
      .maybeSingle(),
    admin
      .from("cabinet_assignments")
      .select(
        "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, status",
      )
      .eq("user_id", userId)
      .eq("status", "active"),
    admin
      .from("project_managers")
      .select(
        "project_id, status, projects!inner(id, cabinet_id, compartment_id, operational_status)",
      )
      .eq("user_id", userId)
      .eq("status", "active")
      .neq("projects.operational_status", "archived"),
    admin
      .from("cabinet_service_assignments")
      .select("cabinet_id, service_key, compartment_id, cabinets!inner(status)")
      .eq("cabinets.status", "active"),
    admin
      .from("cabinet_policies")
      .select("cabinet_id, lpj_reviewer_scope, cabinets!inner(status)")
      .eq("cabinets.status", "active")
      .maybeSingle(),
  ]);

  const activeCabinet = assertQueryOk("active cabinet", cabinetRes) as {
    id: string;
  } | null;
  const profile = assertQueryOk("user profile", profileRes) as {
    id: string;
    email?: string | null;
    account_status: AccountStatus;
    cadre_status: CadreStatus;
    is_system_admin: boolean;
  } | null;

  const assignments = (assertQueryOk("cabinet assignments", assignmentsRes) ??
    []) as PermissionAssignmentInput[];

  const rawPmRows = (assertQueryOk("project managers", projectManagersRes) ??
    []) as Array<{
    project_id: string;
    status: "active" | "ended" | "revoked";
    projects?: JoinedProjectShape | JoinedProjectShape[] | null;
  }>;
  const projectManagers: PermissionProjectManagerInput[] = [];
  for (const row of rawPmRows) {
    const project = extractJoinedProject(row.projects);
    if (!project) continue;
    projectManagers.push({
      project_id: row.project_id,
      cabinet_id: project.cabinet_id,
      compartment_id: project.compartment_id,
      operational_status: project.operational_status,
      status: row.status,
    });
  }

  const serviceAssignments = (assertQueryOk(
    "cabinet service assignments",
    serviceAssignmentsRes,
  ) ?? []) as PermissionServiceAssignmentInput[];
  const policy = assertQueryOk("cabinet policies", policyRes) as {
    lpj_reviewer_scope?: LpjReviewerScope | null;
  } | null;

  const hasKabidAssignment = assignments.some(
    (a) => a.base_role === "kabid" && (a.status ?? "active") === "active",
  );
  let fallbackCompartments: PermissionCompartmentInput[] | undefined;
  if (hasKabidAssignment && activeCabinet?.id && serviceAssignments.length > 0) {
    const compRes = await admin
      .from("compartments")
      .select("id, cabinet_id, field_id")
      .eq("cabinet_id", activeCabinet.id);
    fallbackCompartments = (assertQueryOk("compartments", compRes) ??
      []) as PermissionCompartmentInput[];
  }

  return computeServerPermissions({
    userId,
    email: profile?.email ?? null,
    accountStatus: profile?.account_status ?? "inactive",
    cadreStatus: profile?.cadre_status ?? "not_verified",
    isSystemAdmin: Boolean(profile?.is_system_admin),
    activeCabinetId: activeCabinet?.id ?? null,
    assignments,
    projectManagers,
    serviceAssignments,
    compartments: fallbackCompartments,
    lpjReviewerScope: policy?.lpj_reviewer_scope ?? "both",
  });
}

export function assertActiveAccount(perms: ServerPermissions): void {
  if (perms.accountStatus !== "active") {
    throw new ApiError(
      403,
      "ACCOUNT_INACTIVE: Account must be active to perform this action",
      "ACCOUNT_INACTIVE",
    );
  }
}

export function assertNotSelfApproval(
  actorId: string,
  submitterId: string,
  resourceLabel: string,
): void {
  if (actorId === submitterId) {
    throw new ApiError(
      403,
      `SELF_APPROVAL_FORBIDDEN: Self-approval is forbidden for ${resourceLabel}`,
      "SELF_APPROVAL_FORBIDDEN",
    );
  }
}

export function assertCanReviewLetter(
  perms: ServerPermissions,
  submitterId: string,
): void {
  assertActiveAccount(perms);
  if (!perms.canReviewLetter) {
    throw new ApiError(
      403,
      "FORBIDDEN: Only an active Sekretaris Umum can review correspondence",
      "FORBIDDEN",
    );
  }
  assertNotSelfApproval(perms.userId, submitterId, "correspondence request");
}

export function assertCanApproveFund(
  perms: ServerPermissions,
  submitterId: string,
): void {
  assertActiveAccount(perms);
  if (!perms.canApproveFundRequest) {
    throw new ApiError(
      403,
      "FORBIDDEN: Only an active Bendahara Umum can approve fund requests",
      "FORBIDDEN",
    );
  }
  assertNotSelfApproval(perms.userId, submitterId, "fund request");
}

export function assertCanReviewLpj(
  perms: ServerPermissions,
  submitterId: string,
): void {
  assertActiveAccount(perms);
  if (perms.isBendum) {
    throw new ApiError(
      403,
      "FORBIDDEN: Bendahara Umum is strictly read-only on LPJ review",
      "FORBIDDEN",
    );
  }
  if (!perms.canReviewLPJ) {
    throw new ApiError(
      403,
      "FORBIDDEN: Actor is not authorized to review LPJ under the active cabinet policy",
      "FORBIDDEN",
    );
  }
  assertNotSelfApproval(perms.userId, submitterId, "LPJ report");
}

/**
 * Enforce tiered appointment rules and Bendum/Sekum mutual exclusion:
 * - Leadership roles (ketum..kakom): active System Admin only
 * - Staff role: active Kakom of targetCompartmentId only
 * - Bendum & Sekum are mutually exclusive in the same cabinet (409 ROLE_CONFLICT)
 */
export function assertCanAssignStructuralRole(
  actorPerms: ServerPermissions,
  targetRole: BaseRole,
  targetCompartmentId?: string | null,
  existingActiveRoles?: BaseRole[],
): void {
  assertActiveAccount(actorPerms);

  if (!STRUCTURAL_ROLES.has(targetRole)) {
    throw new ApiError(
      400,
      `Role '${targetRole}' is not a valid structural cabinet role`,
      "INVALID_ROLE",
    );
  }

  if (targetRole === "staff") {
    const isKakomOfTarget =
      typeof targetCompartmentId === "string" &&
      targetCompartmentId.length > 0 &&
      actorPerms.activeAssignments.some(
        (a) =>
          a.status === "active" &&
          a.base_role === "kakom" &&
          a.compartment_id === targetCompartmentId,
      );

    if (!isKakomOfTarget) {
      throw new ApiError(
        403,
        "FORBIDDEN: Only the active Kepala Kompartemen of the target compartment can assign staff",
        "FORBIDDEN",
      );
    }
  } else if (!actorPerms.isSystemAdmin) {
    throw new ApiError(
      403,
      "FORBIDDEN: Only an active System Admin can assign leadership structural roles",
      "FORBIDDEN",
    );
  }

  const existing = new Set<BaseRole>(existingActiveRoles ?? []);
  if (
    (targetRole === "sekum" && existing.has("bendum")) ||
    (targetRole === "bendum" && existing.has("sekum"))
  ) {
    throw new ApiError(
      409,
      "ROLE_CONFLICT: Bendahara Umum and Sekretaris Umum cannot be assigned to the same user in the same cabinet",
      "ROLE_CONFLICT",
    );
  }
}
