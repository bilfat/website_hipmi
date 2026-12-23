"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ResolvedPermissions, OrgRoleProfile } from "@/lib/auth/permission-resolver";
import { SPECIAL_SERVICES_CATALOG } from "@/lib/admin/service-catalog";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { executeOptimisticSliceUpdate } from "@/lib/client/app-data-patchers";
import { formatRoleLabel } from "@/lib/personal/labels";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type {
  BootstrapCabinet,
  BootstrapCompanyPartner,
  BootstrapCompartment,
  BootstrapEvent,
  BootstrapField,
  BootstrapMediaAsset,
  BootstrapMedpartPackage,
  BootstrapPayload,
  BootstrapProject,
  BootstrapProjectManager,
  BootstrapProjectProgressNote,
  BootstrapUser,
  CabinetLeadershipProfile,
  PublicCabinetAssignment,
  ServerPermissions,
} from "@/types/bootstrap";
import type {
  CabinetAssignment,
  ManagerAssignment,
  MockStoreData,
  SpecialServiceKey,
} from "@/types/domain";

export type {
  BootstrapCabinet,
  BootstrapCompanyPartner,
  BootstrapCompartment,
  BootstrapEvent,
  BootstrapField,
  BootstrapMediaAsset,
  BootstrapMedpartPackage,
  BootstrapPayload,
  BootstrapProject,
  BootstrapProjectManager,
  BootstrapProjectProgressNote,
  BootstrapUser,
  CabinetLeadershipProfile,
  PublicCabinetAssignment,
  ServerPermissions,
};

export function buildEmptyBootstrapPayload(): BootstrapPayload {
  return {
    authenticated: false,
    activeCabinetId: null,
    currentUser: null,
    permissions: null,
    faculties: [],
    cabinets: [],
    leadershipProfiles: [],
    fields: [],
    compartments: [],
    masterPositions: [],
    cabinetAssignments: [],
    cabinetServiceAssignments: [],
    projects: [],
    projectManagers: [],
    projectRoster: [],
    projectProgressNotes: [],
    projectTasks: [],
    plenoNotes: [],
    calendarEvents: [],
    events: [],
    ticketTypes: [],
    reservations: [],
    issuedTickets: [],
    correspondenceTemplates: [],
    correspondenceActivities: [],
    correspondenceRequests: [],
    fundRequests: [],
    transactions: [],
    documents: [],
    lpjReports: [],
    businesses: [],
    companies: [],
    articles: [],
    achievements: [],
    medpartPackages: [],
    medpartSubmissions: [],
    feedbackSubmissions: [],
    cmsSettings: {},
    mediaAssets: [],
    notifications: [],
    activityLogs: [],
    auditLogs: [],
    cadreRegistry: [],
    users: [],
    duesSummary: null,
  };
}

function mergeById<T extends { id: string }>(primary: T[], fallback: T[]): T[] {
  if (fallback.length === 0) return primary;
  if (primary.length === 0) return fallback;
  const seen = new Set(primary.map((item) => item.id));
  const merged = [...primary];
  for (const item of fallback) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

function mergeCabinetAssignments(
  primary: BootstrapPayload["cabinetAssignments"],
  fallback: BootstrapPayload["cabinetAssignments"],
): BootstrapPayload["cabinetAssignments"] {
  if (fallback.length === 0) return primary;
  if (primary.length === 0) return fallback;
  const fallbackById = new Map(fallback.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const merged: BootstrapPayload["cabinetAssignments"] = [];

  for (const item of primary) {
    seen.add(item.id);
    const pubItem = fallbackById.get(item.id);
    if (pubItem && "display_name" in pubItem && isCabinetAssignmentRecord(item)) {
      merged.push({
        ...item,
        display_name: pubItem.display_name,
        avatar_url: pubItem.avatar_url,
        faculty_name: pubItem.faculty_name,
        study_program_name: pubItem.study_program_name,
      });
    } else {
      merged.push(item);
    }
  }
  for (const item of fallback) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

/**
 * Merge public portal bootstrap data with authenticated user-scoped bootstrap data.
 * Public collections stay available for portal navigation without relaxing SoD isolation
 * on private collections.
 */
export function mergePublicAndMeBootstrap(
  pub: BootstrapPayload,
  me: BootstrapPayload | null,
): BootstrapPayload {
  if (!me || !me.authenticated || !me.currentUser) {
    return pub;
  }

  return {
    authenticated: true,
    activeCabinetId: me.activeCabinetId ?? pub.activeCabinetId,
    currentUser: me.currentUser,
    permissions: me.permissions,
    faculties: me.faculties.length > 0 ? me.faculties : pub.faculties,
    cabinets: me.cabinets.length > 0 ? me.cabinets : pub.cabinets,
    leadershipProfiles:
      me.leadershipProfiles.length > 0
        ? me.leadershipProfiles
        : pub.leadershipProfiles,
    fields: me.fields.length > 0 ? me.fields : pub.fields,
    compartments:
      me.compartments.length > 0 ? me.compartments : pub.compartments,
    masterPositions: me.masterPositions,
    cabinetAssignments: mergeCabinetAssignments(
      me.cabinetAssignments,
      pub.cabinetAssignments,
    ),
    cabinetServiceAssignments: me.cabinetServiceAssignments,
    projects: mergeById(me.projects, pub.projects),
    projectManagers: me.projectManagers,
    projectRoster: me.projectRoster,
    projectProgressNotes: mergeById(
      me.projectProgressNotes,
      pub.projectProgressNotes,
    ),
    projectTasks: me.projectTasks,
    plenoNotes: me.plenoNotes,
    calendarEvents: mergeById(me.calendarEvents, pub.calendarEvents),
    events: mergeById(me.events, pub.events),
    ticketTypes: mergeById(me.ticketTypes, pub.ticketTypes),
    reservations: me.reservations,
    issuedTickets: me.issuedTickets,
    correspondenceTemplates: me.correspondenceTemplates,
    correspondenceActivities: me.correspondenceActivities,
    correspondenceRequests: me.correspondenceRequests,
    fundRequests: me.fundRequests,
    transactions: me.transactions,
    documents: me.documents,
    lpjReports: me.lpjReports,
    businesses: mergeById(me.businesses, pub.businesses),
    companies: me.companies,
    articles: mergeById(me.articles, pub.articles),
    achievements: mergeById(me.achievements, pub.achievements),
    medpartPackages: mergeById(me.medpartPackages, pub.medpartPackages),
    medpartSubmissions: me.medpartSubmissions,
    feedbackSubmissions: me.feedbackSubmissions,
    cmsSettings: { ...pub.cmsSettings, ...me.cmsSettings },
    mediaAssets: me.mediaAssets,
    notifications: me.notifications,
    activityLogs: me.activityLogs,
    auditLogs: me.auditLogs,
    cadreRegistry: me.cadreRegistry,
    users: me.users,
    duesSummary: me.duesSummary ?? pub.duesSummary ?? null,
  };
}

function isCabinetAssignmentRecord(
  item: CabinetAssignment | PublicCabinetAssignment,
): item is CabinetAssignment {
  return "user_id" in item && typeof item.user_id === "string";
}

/**
 * Project live `BootstrapPayload` onto the domain `MockStoreData` collection shape
 * so migrated UI screens read uniform live data without `localStorage` or `seed.ts`.
 */
export function mapBootstrapToStore(payload: BootstrapPayload): MockStoreData {
  const managersByProject = new Map<string, ManagerAssignment[]>();
  for (const pm of payload.projectManagers) {
    const list = managersByProject.get(pm.project_id) ?? [];
    list.push({
      user_id: pm.user_id,
      assigned_by: pm.assigned_by,
      assigned_at: pm.assigned_at,
      status: pm.status,
    });
    managersByProject.set(pm.project_id, list);
  }

  return {
    schema_version: "2.0-live",
    current_user_id: payload.currentUser?.id ?? "",
    users: payload.users,
    faculties: payload.faculties,
    cabinets: payload.cabinets,
    fields: payload.fields,
    compartments: payload.compartments,
    projects: payload.projects.map((project) => ({
      ...project,
      managers:
        managersByProject.get(project.id) ?? project.managers ?? undefined,
    })),
    tasks: payload.projectTasks,
    roster: payload.projectRoster,
    pleno_notes: payload.plenoNotes,
    cabinet_service_assignments: payload.cabinetServiceAssignments,
    master_positions: payload.masterPositions,
    cabinet_assignments: payload.cabinetAssignments.filter(
      isCabinetAssignmentRecord,
    ),
    cadre_registry: payload.cadreRegistry,
    calendar_events: payload.calendarEvents,
    events: payload.events,
    ticket_types: payload.ticketTypes,
    reservations: payload.reservations,
    tickets: payload.issuedTickets,
    correspondence_templates: payload.correspondenceTemplates,
    correspondence_activities: payload.correspondenceActivities,
    correspondence: payload.correspondenceRequests,
    fund_requests: payload.fundRequests,
    finance_transactions: payload.transactions,
    documents: payload.documents,
    lpjs: payload.lpjReports,
    businesses: payload.businesses,
    companies: payload.companies.map((c) => ({
      ...c,
      pic_private_name: c.pic_private_name ?? "",
      pic_private_contact: c.pic_private_contact ?? "",
    })),
    articles: payload.articles,
    achievements: payload.achievements,
    medpart_submissions: payload.medpartSubmissions,
    medpart_packages: payload.medpartPackages,
    feedback: payload.feedbackSubmissions,
    notifications: payload.notifications,
    activity_history: payload.activityLogs,
    audit_events: payload.auditLogs,
  };
}

/**
 * Convert authoritative `ServerPermissions` + `BootstrapPayload` into the UI
 * `ResolvedPermissions` shape used by shared navigation and shell components.
 */
export function resolvePermissionsFromAppData(
  currentUser: BootstrapUser | null,
  serverPerms: ServerPermissions | null,
  data: BootstrapPayload,
): ResolvedPermissions {
  const emptyServiceLabels = {} as Record<SpecialServiceKey, string>;
  for (const svc of SPECIAL_SERVICES_CATALOG) {
    emptyServiceLabels[svc.key] = "Belum ditetapkan";
  }

  if (!currentUser || !serverPerms) {
    return {
      canAccessPersonal: false,
      canAccessKeanggotaan: false,
      canAccessOrganization: false,
      canAccessWorkspace: false,
      canAccessAdmin: false,
      orgRoleProfile: "none",
      isPureProjectManager: false,
      roleBadgeTitle: "Pengunjung",
      roleScopeSubtitle: "Portal Publik",
      primaryWorkspaceHref: null,
      managedFieldId: null,
      managedCompartmentId: null,
      managedCompartmentIds: [],
      managedProjectIds: [],
      activeAssignments: [],
      isSekum: false,
      isBendum: false,
      isKakom: false,
      isKabid: false,
      isTopManagement: false,
      isSystemAdmin: false,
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
      canManageCadres: false,
      canVerifyCadres: false,
      canManageBusinesses: false,
      canManagePartnerships: false,
      canReadSponsors: false,
      canManageFeedback: false,
      canReviewLPJ: false,
      assignedSpecialServices: [],
      serviceOwnerLabels: emptyServiceLabels,
      allowedAreas: [],
      assignedWorkspaces: [],
    };
  }

  const activeCabinetId =
    serverPerms.activeCabinetId ?? data.activeCabinetId ?? null;
  const serviceConfig =
    data.cabinetServiceAssignments.find(
      (item) => !activeCabinetId || item.cabinet_id === activeCabinetId,
    ) ?? data.cabinetServiceAssignments[0];

  const serviceOwnerLabels = { ...emptyServiceLabels };
  if (serviceConfig) {
    for (const svc of SPECIAL_SERVICES_CATALOG) {
      const compId = serviceConfig.service_owners?.[svc.key];
      const comp = compId
        ? data.compartments.find((c) => c.id === compId)
        : undefined;
      if (comp) {
        serviceOwnerLabels[svc.key] = comp.name;
      }
    }
  }

  const assignedWorkspaces: ResolvedPermissions["assignedWorkspaces"] = [];
  const seenKeys = new Set<string>();
  const pushWorkspace = (
    item: ResolvedPermissions["assignedWorkspaces"][number],
  ) => {
    const key = `${item.type}:${item.id}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    assignedWorkspaces.push(item);
  };

  for (const fieldId of serverPerms.managedFieldIds) {
    const field = data.fields.find((f) => f.id === fieldId);
    pushWorkspace({
      type: "field",
      id: fieldId,
      name: field?.name ?? "Bidang",
      roleTitle: "Kepala Bidang",
      href: `/workspace/${fieldId}`,
    });
  }

  for (const compId of serverPerms.managedCompartmentIds) {
    const comp = data.compartments.find((c) => c.id === compId);
    const isCompKakom = serverPerms.activeAssignments.some(
      (a) => a.compartment_id === compId && a.base_role === "kakom",
    );
    pushWorkspace({
      type: "compartment",
      id: compId,
      name: comp?.name ?? "Kompartemen",
      roleTitle: isCompKakom ? "Kepala Kompartemen" : "Staff Kompartemen",
      href: `/workspace/${compId}`,
    });
  }

  for (const projectId of serverPerms.managedProjectIds) {
    const project = data.projects.find((p) => p.id === projectId);
    pushWorkspace({
      type: "project",
      id: projectId,
      name: project?.name ?? "Program Kerja",
      roleTitle: "Pengelola Proker",
      href: `/workspace/projects/${projectId}`,
    });
  }

  const primaryRole =
    serverPerms.activeAssignments[0]?.base_role ?? currentUser.base_role;
  let roleBadgeTitle = formatRoleLabel(primaryRole);
  let roleScopeSubtitle = "Personal Area";

  if (serverPerms.isTopManagement) {
    roleBadgeTitle = "Pimpinan Kabinet";
    roleScopeSubtitle = `${formatRoleLabel(primaryRole)} • Seluruh Kabinet`;
  } else if (serverPerms.isSekum) {
    const sekumAsg = serverPerms.activeAssignments.find((a) => a.base_role === "sekum");
    roleBadgeTitle = sekumAsg?.position_title || "Sekretaris Umum";
    roleScopeSubtitle = "Administrasi & Persuratan";
  } else if (serverPerms.isBendum) {
    const bendumAsg = serverPerms.activeAssignments.find((a) => a.base_role === "bendum");
    roleBadgeTitle = bendumAsg?.position_title || "Bendahara Umum";
    roleScopeSubtitle = "Keuangan & Kas Kabinet";
  } else if (serverPerms.isKabid) {
    const field = data.fields.find((f) => f.id === serverPerms.managedFieldId);
    roleBadgeTitle = "Kepala Bidang";
    roleScopeSubtitle = field?.name ?? "Monitoring Bidang";
  } else if (serverPerms.isKakom) {
    const comp = data.compartments.find(
      (c) => c.id === serverPerms.managedCompartmentId,
    );
    roleBadgeTitle = "Kepala Kompartemen";
    roleScopeSubtitle = comp?.name ?? "Operasional Kompartemen";
  } else if (serverPerms.isPureProjectManager) {
    const proj = data.projects.find(
      (p) => p.id === serverPerms.managedProjectIds[0],
    );
    roleBadgeTitle = "Pengelola Proker";
    roleScopeSubtitle = proj?.name ?? "Workspace Proker";
  } else if (serverPerms.isStaff && serverPerms.canAccessOrganization) {
    const comp = data.compartments.find(
      (c) => c.id === serverPerms.managedCompartmentId,
    );
    roleBadgeTitle = "Staff Kompartemen";
    roleScopeSubtitle = comp?.name ?? "Operasional Unit";
  } else if (serverPerms.isSystemAdmin) {
    roleBadgeTitle = "Admin Sistem";
    roleScopeSubtitle = "Tata Kelola Sistem";
  }

  let primaryWorkspaceHref: string | null = null;
  if (serverPerms.isPureProjectManager && serverPerms.managedProjectIds[0]) {
    primaryWorkspaceHref = `/workspace/projects/${serverPerms.managedProjectIds[0]}`;
  } else if (serverPerms.isKabid && serverPerms.managedFieldId) {
    primaryWorkspaceHref = `/workspace/${serverPerms.managedFieldId}`;
  } else if (
    (serverPerms.isKakom || serverPerms.isStaff) &&
    serverPerms.managedCompartmentId
  ) {
    primaryWorkspaceHref = `/workspace/${serverPerms.managedCompartmentId}`;
  } else if (assignedWorkspaces[0]) {
    primaryWorkspaceHref = assignedWorkspaces[0].href;
  }

  const allowedAreas: ResolvedPermissions["allowedAreas"] = [];
  if (serverPerms.canAccessPersonal) allowedAreas.push("personal");
  if (serverPerms.canAccessOrganization) allowedAreas.push("organization");
  if (serverPerms.canAccessWorkspace) allowedAreas.push("workspace");
  if (serverPerms.canAccessAdmin) allowedAreas.push("admin");

  const activeAssignments: CabinetAssignment[] =
    data.cabinetAssignments.filter(
      (a): a is CabinetAssignment =>
        isCabinetAssignmentRecord(a) &&
        a.user_id === currentUser.id &&
        a.status === "active" &&
        (!activeCabinetId || a.cabinet_id === activeCabinetId),
    );

  return {
    canAccessPersonal: serverPerms.canAccessPersonal,
    canAccessKeanggotaan: serverPerms.canAccessKeanggotaan,
    canAccessOrganization: serverPerms.canAccessOrganization,
    canAccessWorkspace: serverPerms.canAccessWorkspace,
    canAccessAdmin: serverPerms.canAccessAdmin,
    orgRoleProfile: serverPerms.orgRoleProfile as OrgRoleProfile,
    isPureProjectManager: serverPerms.isPureProjectManager,
    roleBadgeTitle,
    roleScopeSubtitle,
    primaryWorkspaceHref,
    managedFieldId: serverPerms.managedFieldId,
    managedCompartmentId: serverPerms.managedCompartmentId,
    managedCompartmentIds: serverPerms.managedCompartmentIds,
    managedProjectIds: serverPerms.managedProjectIds,
    activeAssignments,
    isSekum: serverPerms.isSekum,
    isBendum: serverPerms.isBendum,
    isKakom: serverPerms.isKakom,
    isKabid: serverPerms.isKabid,
    isTopManagement: serverPerms.isTopManagement,
    isSystemAdmin: serverPerms.isSystemAdmin,
    canManageLetters: serverPerms.canManageLetters,
    canCreateLetter: serverPerms.canCreateLetter,
    canReviewLetter: serverPerms.canReviewLetter,
    canManageFinance: serverPerms.canManageFinance,
    canCreateFundRequest: serverPerms.canCreateFundRequest,
    canApproveFundRequest: serverPerms.canApproveFundRequest,
    canDisburseFund: serverPerms.canDisburseFund,
    canManageEvents: serverPerms.canManageEvents,
    canVerifyTicketPayment: serverPerms.canVerifyTicketPayment,
    canScanAttendance: serverPerms.canScanAttendance,
    canReviewMedpart: serverPerms.canReviewMedpart,
    canPublishMedpart: serverPerms.canPublishMedpart,
    canCreateContent: serverPerms.canCreateContent,
    canPublishContent: serverPerms.canPublishContent,
    canManageCadres: serverPerms.canManageCadres,
    canVerifyCadres: serverPerms.canVerifyCadres,
    canManageBusinesses: serverPerms.canManageBusinesses,
    canManagePartnerships: serverPerms.canManagePartnerships,
    canReadSponsors: serverPerms.canReadSponsors,
    canManageFeedback: serverPerms.canManageFeedback,
    canReviewLPJ: serverPerms.canReviewLPJ,
    assignedSpecialServices: serverPerms.assignedSpecialServices,
    serviceOwnerLabels,
    allowedAreas,
    assignedWorkspaces,
  };
}

export interface AppDataContextValue {
  data: BootstrapPayload;
  store: MockStoreData;
  currentUser: BootstrapUser | null;
  permissions: ServerPermissions | null;
  uiPermissions: ResolvedPermissions;
  activeCabinet: BootstrapCabinet | null;
  leadershipProfiles: CabinetLeadershipProfile[];
  medpartPackages: BootstrapMedpartPackage[];
  cmsSettings: Record<string, unknown>;
  mediaAssets: BootstrapMediaAsset[];
  isLoading: boolean;
  isAuthenticated: boolean;
  authEpoch: number;
  error: string | null;
  refresh: () => Promise<void>;
  refreshMeOnly: () => Promise<void>;
  clearAppDataCaches: () => void;
  patchPayload: (
    updater: (prev: BootstrapPayload) => BootstrapPayload,
    options?: { touchesPublicSlice?: boolean },
  ) => void;
  runOptimisticMutation: <TResult, TSnapshot>(opts: {
    captureSnapshot: (prev: BootstrapPayload) => TSnapshot;
    applyOptimistic: (prev: BootstrapPayload) => BootstrapPayload;
    rollback: (prev: BootstrapPayload, snapshot: TSnapshot) => BootstrapPayload;
    request: () => Promise<TResult>;
    applyConfirmed?: (prev: BootstrapPayload, result: TResult) => BootstrapPayload;
    touchesPublicSlice?: boolean;
  }) => Promise<TResult>;
  markNotificationsRead: (notificationIds?: string[]) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);
const PUBLIC_DATA_MUTATION_GROUPS = new Set([
  "admin", "assignments", "auth", "businesses", "cabinets", "cadres",
  "calendar", "cms", "events", "me", "medpart", "projects", "ticketing",
]);
const PUBLIC_BOOTSTRAP_REUSE_MS = 20_000;
const BACKGROUND_SYNC_INTERVAL_MS = 60_000;
const FOCUS_SYNC_COOLDOWN_MS = 30_000;

export function AppDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [data, setData] = useState<BootstrapPayload>(buildEmptyBootstrapPayload);
  const dataRef = useRef<BootstrapPayload>(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authEpoch, setAuthEpoch] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const publicCacheRef = useRef<{ payload: BootstrapPayload; fetchedAt: number } | null>(null);
  const publicVersionRef = useRef(0);
  const publicLoadedVersionRef = useRef(-1);
  const sessionKnownRef = useRef(false);
  const anonymousRef = useRef(false);
  const authMutationRef = useRef(false);
  const mutationVersionRef = useRef(0);
  const lastSyncAtRef = useRef(0);
  const refreshInFlightRef = useRef<{ version: number; promise: Promise<void> } | null>(null);

  useEffect(() => {
    const handleMutation = (event: Event) => {
      const group = (event as CustomEvent<string>).detail;
      mutationVersionRef.current += 1;
      if (PUBLIC_DATA_MUTATION_GROUPS.has(group)) publicVersionRef.current += 1;
      if (group === "auth") authMutationRef.current = true;
    };
    window.addEventListener("hipmi:api-mutation", handleMutation);
    return () => window.removeEventListener("hipmi:api-mutation", handleMutation);
  }, []);

  const refresh = useCallback((): Promise<void> => {
    const version = mutationVersionRef.current;
    const inFlight = refreshInFlightRef.current;
    if (inFlight?.version === version) return inFlight.promise;

    const promise = (async () => {
    const reqId = ++requestSeqRef.current;
    const cachedPublic = publicCacheRef.current;
    const publicVersion = publicVersionRef.current;
    const reusePublic = cachedPublic &&
      publicLoadedVersionRef.current === publicVersion &&
      Date.now() - cachedPublic.fetchedAt < PUBLIC_BOOTSTRAP_REUSE_MS;
    const publicPromise = reusePublic
      ? Promise.resolve(cachedPublic.payload)
      : apiFetch<BootstrapPayload>("/api/v1/public/bootstrap", {
          method: "GET", cache: "no-store",
        }).then((payload) => {
          publicCacheRef.current = { payload, fetchedAt: Date.now() };
          publicLoadedVersionRef.current = publicVersion;
          return payload;
        });

    const fetchMe = !sessionKnownRef.current || !anonymousRef.current || authMutationRef.current;
    const mePromise = (fetchMe
      ? apiFetch<BootstrapPayload>("/api/v1/me/bootstrap", {
          method: "GET", cache: "no-store",
        })
      : Promise.resolve(null)).catch((err: unknown) => {
      if (
        err instanceof ClientApiError &&
        (err.status === 401 || err.status === 403)
      ) {
        return null;
      }
      throw err;
    });

    const [publicResult, meResult] = await Promise.allSettled([
      publicPromise,
      mePromise,
    ]);

    if (reqId !== requestSeqRef.current) {
      return;
    }

    if (meResult.status === "fulfilled") {
      sessionKnownRef.current = true;
      anonymousRef.current = !meResult.value?.authenticated;
      authMutationRef.current = false;
    }

    if (publicResult.status === "fulfilled") {
      const mePayload =
        meResult.status === "fulfilled" ? meResult.value : null;
      const merged = mergePublicAndMeBootstrap(publicResult.value, mePayload);
      setData(merged);
      if (meResult.status === "rejected") {
        const msg =
          meResult.reason instanceof Error
            ? meResult.reason.message
            : "Gagal memuat data sesi pengguna.";
        setError(msg);
      } else {
        setError(null);
      }
    } else {
      const msg =
        publicResult.reason instanceof Error
          ? publicResult.reason.message
          : "Gagal memuat data aplikasi.";
      setError(msg);
      if (meResult.status === "fulfilled" && meResult.value) {
        setData(meResult.value);
      }
    }

    lastSyncAtRef.current = Date.now();
    setIsLoading(false);
    })();
    refreshInFlightRef.current = { version, promise };
    const clear = () => {
      if (refreshInFlightRef.current?.promise === promise) {
        refreshInFlightRef.current = null;
      }
    };
    promise.then(clear, clear);
    return promise;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Server-friendly silent auto-sync: polls every 60s when visible & authenticated,
  // and refreshes on returning to tab after >= 30s cooldown.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const triggerSilentSync = (minGapMs: number) => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      if (!sessionKnownRef.current || anonymousRef.current) return;
      if (refreshInFlightRef.current) return;
      if (Date.now() - lastSyncAtRef.current < minGapMs) return;
      void refresh();
    };

    const handleVisibilityOrFocus = () => {
      triggerSilentSync(FOCUS_SYNC_COOLDOWN_MS);
    };

    const intervalId = window.setInterval(() => {
      triggerSilentSync(BACKGROUND_SYNC_INTERVAL_MS - 1_000);
    }, BACKGROUND_SYNC_INTERVAL_MS);

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [refresh]);

  const clearAppDataCaches = useCallback(() => {
    publicCacheRef.current = null;
    publicLoadedVersionRef.current = -1;
    sessionKnownRef.current = false;
    anonymousRef.current = false;
    authMutationRef.current = true;
    lastSyncAtRef.current = 0;
    refreshInFlightRef.current = null;
    setAuthEpoch((prev) => prev + 1);
  }, []);

  const patchPayload = useCallback(
    (
      updater: (prev: BootstrapPayload) => BootstrapPayload,
      options?: { touchesPublicSlice?: boolean },
    ) => {
      if (options?.touchesPublicSlice) {
        // Never write authenticated/draft records into the anonymous public cache.
        publicCacheRef.current = null;
      }
      setData((prev) => {
        const next = updater(prev);
        dataRef.current = next;
        return next;
      });
    },
    [],
  );

  const runOptimisticMutation = useCallback(
    <TResult, TSnapshot>(opts: {
      captureSnapshot: (prev: BootstrapPayload) => TSnapshot;
      applyOptimistic: (prev: BootstrapPayload) => BootstrapPayload;
      rollback: (prev: BootstrapPayload, snapshot: TSnapshot) => BootstrapPayload;
      request: () => Promise<TResult>;
      applyConfirmed?: (prev: BootstrapPayload, result: TResult) => BootstrapPayload;
      touchesPublicSlice?: boolean;
    }): Promise<TResult> =>
      executeOptimisticSliceUpdate({
        getState: () => dataRef.current,
        applyPatch: patchPayload,
        ...opts,
      }),
    [patchPayload],
  );

  const refreshMeOnly = useCallback(async () => {
    try {
      const mePayload = await apiFetch<BootstrapPayload>("/api/v1/me/bootstrap", {
        method: "GET",
        cache: "no-store",
      });
      sessionKnownRef.current = true;
      anonymousRef.current = !mePayload.authenticated;
      authMutationRef.current = false;
      lastSyncAtRef.current = Date.now();
      setData((prev) => {
        const next = mergePublicAndMeBootstrap(
          publicCacheRef.current?.payload ?? prev,
          mePayload,
        );
        dataRef.current = next;
        return next;
      });
      setError(null);
    } catch (err: unknown) {
      if (
        err instanceof ClientApiError &&
        (err.status === 401 || err.status === 403)
      ) {
        anonymousRef.current = true;
        return;
      }
      throw err;
    }
  }, []);

  const markNotificationsRead = useCallback(
    async (notificationIds?: string[]) => {
      const userId = data.currentUser?.id;
      if (!userId) return;

      const idSet = notificationIds ? new Set(notificationIds) : null;
      const ownUnreadIds = data.notifications
        .filter(
          (n) =>
            !n.read &&
            n.user_id === userId &&
            (idSet === null || idSet.has(n.id)),
        )
        .map((n) => n.id);

      setData((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => {
          const isTarget =
            (!n.user_id || n.user_id === userId) &&
            (idSet === null || idSet.has(n.id));
          return isTarget ? { ...n, read: true } : n;
        }),
      }));

      if (ownUnreadIds.length === 0) return;

      try {
        const supabase = createSupabaseBrowserClient();
        await supabase
          .from("notifications")
          .update({ is_read: true })
          .in("id", ownUnreadIds)
          .eq("user_id", userId);
      } catch {
        // Non-blocking fallback: UI already updated optimistically
      }
    },
    [data.currentUser?.id, data.notifications],
  );

  const store = useMemo(() => mapBootstrapToStore(data), [data]);
  const uiPermissions = useMemo(
    () => resolvePermissionsFromAppData(data.currentUser, data.permissions, data),
    [data],
  );
  const activeCabinet = useMemo(
    () =>
      data.cabinets.find((c) => c.id === data.activeCabinetId) ??
      data.cabinets.find((c) => c.status === "active") ??
      data.cabinets[0] ??
      null,
    [data.cabinets, data.activeCabinetId],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      data,
      store,
      currentUser: data.currentUser,
      permissions: data.permissions,
      uiPermissions,
      activeCabinet,
      leadershipProfiles: data.leadershipProfiles,
      medpartPackages: data.medpartPackages,
      cmsSettings: data.cmsSettings,
      mediaAssets: data.mediaAssets,
      isLoading,
      isAuthenticated: Boolean(data.authenticated && data.currentUser),
      authEpoch,
      error,
      refresh,
      refreshMeOnly,
      clearAppDataCaches,
      patchPayload,
      runOptimisticMutation,
      markNotificationsRead,
    }),
    [
      data,
      store,
      uiPermissions,
      activeCabinet,
      isLoading,
      authEpoch,
      error,
      refresh,
      refreshMeOnly,
      clearAppDataCaches,
      patchPayload,
      runOptimisticMutation,
      markNotificationsRead,
    ],
  );

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error("useAppData must be used inside <AppDataProvider>");
  }
  return ctx;
}
