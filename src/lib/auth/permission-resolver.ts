import { User, MockStoreData, SpecialServiceKey, CabinetAssignment } from "@/types/domain";
import { formatRoleLabel } from "@/lib/personal/labels";
import {
  getCabinetServiceAssignment,
  SPECIAL_SERVICES_CATALOG,
} from "@/lib/admin/service-catalog";

export type OrgRoleProfile =
  | "top_management"
  | "sekum"
  | "bendum"
  | "kabid"
  | "kakom"
  | "staff"
  | "project_manager"
  | "none";

export interface ResolvedPermissions {
  canAccessPersonal: boolean;
  canAccessKeanggotaan: boolean; // Only verified cadres
  canAccessOrganization: boolean;
  canAccessWorkspace: boolean;
  canAccessAdmin: boolean;
  orgRoleProfile: OrgRoleProfile;
  isPureProjectManager: boolean;
  roleBadgeTitle: string;
  roleScopeSubtitle: string;
  primaryWorkspaceHref: string | null;
  managedFieldId: string | null;
  managedCompartmentId: string | null;
  managedCompartmentIds: string[];
  managedProjectIds: string[];
  activeAssignments: CabinetAssignment[];
  isSekum: boolean;
  isBendum: boolean;
  isKakom: boolean;
  isKabid: boolean;
  isTopManagement: boolean;
  isSystemAdmin: boolean;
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
  canManageCadres: boolean;
  canVerifyCadres: boolean;
  canManageBusinesses: boolean;
  canManagePartnerships: boolean;
  canReadSponsors: boolean;
  canManageFeedback: boolean;
  canReviewLPJ: boolean;
  assignedSpecialServices: SpecialServiceKey[];
  serviceOwnerLabels: Record<SpecialServiceKey, string>;
  allowedAreas: ("personal" | "organization" | "workspace" | "admin")[];
  assignedWorkspaces: {
    type: "field" | "compartment" | "project";
    id: string;
    name: string;
    roleTitle: string;
    href: string;
  }[];
}

export function resolveUserPermissions(user: User, store: MockStoreData): ResolvedPermissions {
  const isAccountActive = user.account_status === "active";
  const isVerifiedCadre = user.cadre_status === "verified";
  const activeCabinet = store.cabinets.find((c) => c.status === "active") || store.cabinets[0];

  // Canonical active structural assignments from cabinet_assignments (multi-assignment ready)
  const activeAssignments = (store.cabinet_assignments || []).filter(
    (a) =>
      a.user_id === user.id &&
      a.status === "active" &&
      (!activeCabinet || a.cabinet_id === activeCabinet.id)
  );

  const activeRoles = new Set<string>(activeAssignments.map((a) => a.base_role));
  if (activeAssignments.length === 0) {
    activeRoles.add(user.base_role);
  }
  const role = activeAssignments[0]?.base_role || user.base_role;

  // Explicit System Config #1: is_system_admin (Segregation of Duties — never auto-granted by structural role)
  const isSystemAdmin =
    user.is_system_admin === true ||
    user.base_role === "system_admin" ||
    (user.additional_permissions || []).includes("system:superadmin");

  const isTopManagement =
    activeRoles.has("ketum") || activeRoles.has("waketum") || activeRoles.has("sekjen");
  const isSekum = activeRoles.has("sekum");
  const isBendum = activeRoles.has("bendum");
  const isKabid = activeRoles.has("kabid");
  const isKakom = activeRoles.has("kakom");
  const isStaff = activeRoles.has("staff");

  // Assigned Workspaces
  const assignedWorkspaces: ResolvedPermissions["assignedWorkspaces"] = [];
  const addedWorkspaceKeys = new Set<string>();
  const pushWorkspace = (item: ResolvedPermissions["assignedWorkspaces"][number]) => {
    const k = `${item.type}:${item.id}`;
    if (addedWorkspaceKeys.has(k)) return;
    addedWorkspaceKeys.add(k);
    assignedWorkspaces.push(item);
  };

  let managedFieldId: string | null = null;
  let managedCompartmentId: string | null = null;
  const managedCompartmentIds: string[] = [];
  const managedProjectIds: string[] = [];

  // 1. Fields (Kabid)
  if (isKabid) {
    const fieldIdsFromAssignments = activeAssignments
      .filter((a) => a.base_role === "kabid" && a.field_id)
      .map((a) => a.field_id as string);
    const fields = store.fields.filter(
      (f) => f.leader_user_id === user.id || fieldIdsFromAssignments.includes(f.id)
    );
    fields.forEach((f) => {
      if (!managedFieldId) managedFieldId = f.id;
      pushWorkspace({
        type: "field",
        id: f.id,
        name: f.name,
        roleTitle: "Kepala Bidang",
        href: `/workspace/${f.id}`,
      });
    });
  }

  // 2. Compartments (Kakom or Staff assigned via cabinet_assignments)
  const compAssignments = activeAssignments.filter(
    (a) => (a.base_role === "kakom" || a.base_role === "staff") && a.compartment_id
  );
  compAssignments.forEach((asg) => {
    const comp = store.compartments.find((c) => c.id === asg.compartment_id);
    if (!comp) return;
    if (!managedCompartmentId) managedCompartmentId = comp.id;
    if (!managedCompartmentIds.includes(comp.id)) managedCompartmentIds.push(comp.id);
    pushWorkspace({
      type: "compartment",
      id: comp.id,
      name: comp.name,
      roleTitle: asg.base_role === "kakom" ? "Kepala Kompartemen" : "Staff Kompartemen",
      href: `/workspace/${comp.id}`,
    });
  });

  if (isKakom && managedCompartmentIds.length === 0) {
    const ledComps = store.compartments.filter((c) => c.leader_user_id === user.id);
    ledComps.forEach((c) => {
      if (!managedCompartmentId) managedCompartmentId = c.id;
      if (!managedCompartmentIds.includes(c.id)) managedCompartmentIds.push(c.id);
      pushWorkspace({
        type: "compartment",
        id: c.id,
        name: c.name,
        roleTitle: "Kepala Kompartemen",
        href: `/workspace/${c.id}`,
      });
    });
  }

  // 3. Projects (Project Managers — assigned by Kakom in project_managers)
  const managedProjects = store.projects.filter((p) =>
    (p.managers || []).some((m) => m.user_id === user.id && m.status === "active")
  );
  managedProjects.forEach((p) => {
    managedProjectIds.push(p.id);
    pushWorkspace({
      type: "project",
      id: p.id,
      name: p.name,
      roleTitle: "Pengelola Proker",
      href: `/workspace/projects/${p.id}`,
    });
  });

  // Pure All-in-One 7 Special Service Assignments (Decision #5: strictly by active Compartment ownership!)
  const cabinetServiceCfg = getCabinetServiceAssignment(store);
  const serviceOwnerLabels = {} as Record<SpecialServiceKey, string>;
  const assignedSpecialServices: SpecialServiceKey[] = [];

  SPECIAL_SERVICES_CATALOG.forEach((svc) => {
    const ownerCompId = cabinetServiceCfg.service_owners[svc.key];
    const ownerComp = store.compartments.find((c) => c.id === ownerCompId);
    serviceOwnerLabels[svc.key] = ownerComp ? ownerComp.name : "Belum ditetapkan";
    if (managedCompartmentIds.includes(ownerCompId)) {
      assignedSpecialServices.push(svc.key);
    }
  });

  const ownsService = (key: SpecialServiceKey) => assignedSpecialServices.includes(key);

  // Operational Event & Attendance Permissions (tied to Structural Unit / Project Manager role)
  // Ketum / Waketum / Sekjen are read-only observers across operational Events
  // Staff Kompartemen inherits full compartment operational capability alongside Kakom
  const hasManagedProjects = managedProjectIds.length > 0;
  const hasCompartmentStaff = isStaff && managedCompartmentIds.length > 0;
  const canManageEvents = isKabid || isKakom || hasCompartmentStaff || hasManagedProjects;
  const canVerifyTicketPayment = isKabid || isKakom || hasCompartmentStaff || hasManagedProjects;
  const canScanAttendance = isKabid || isKakom || hasCompartmentStaff || hasManagedProjects;

  // 7 Special Services — Pure All-in-One (System Admin also holds full CRUD across all 7 services)
  const canManageCadres = ownsService("cadres") || isSystemAdmin;
  const canVerifyCadres = ownsService("cadres") || isSystemAdmin;
  const canReviewMedpart = ownsService("medpart") || isSystemAdmin;
  const canPublishMedpart = ownsService("medpart") || isSystemAdmin;
  const canCreateContent = ownsService("articles") || ownsService("achievements") || isSystemAdmin;
  const canPublishContent = ownsService("articles") || ownsService("achievements") || isSystemAdmin;
  const canManageBusinesses = ownsService("businesses") || isSystemAdmin;
  const canManagePartnerships = ownsService("companies") || isSystemAdmin;
  const canManageFeedback = ownsService("feedback") || isSystemAdmin;

  // Explicit System Config #2: lpj_reviewer_scope (Bendum is ALWAYS Read-Only on LPJ!)
  const canReviewLPJ =
    !isBendum &&
    ((cabinetServiceCfg.lpj_reviewer_scope === "top_management" && isTopManagement) ||
      (cabinetServiceCfg.lpj_reviewer_scope === "sekum" && isSekum) ||
      (cabinetServiceCfg.lpj_reviewer_scope === "both" && (isTopManagement || isSekum)));

  // Pure Project Manager: manages project(s) ONLY, no structural cabinet assignment
  const hasStructuralAssignment =
    isTopManagement || isSekum || isBendum || isKabid || isKakom || (isStaff && managedCompartmentIds.length > 0);

  const isPureProjectManager =
    isAccountActive && !hasStructuralAssignment && !isSystemAdmin && hasManagedProjects;

  const hasWorkspace = assignedWorkspaces.length > 0;

  const canAccessPersonal = isAccountActive;
  const canAccessKeanggotaan = isAccountActive && isVerifiedCadre;

  const canAccessOrganization =
    isAccountActive && (hasStructuralAssignment || hasManagedProjects);

  const canAccessWorkspace = isAccountActive && hasWorkspace;
  const canAccessAdmin = isAccountActive && isSystemAdmin;

  // Unified Role Profile & Sidebar Badge
  let orgRoleProfile: OrgRoleProfile = "none";
  let roleBadgeTitle = formatRoleLabel(role);
  let roleScopeSubtitle = "Personal Area";

  if (isTopManagement) {
    orgRoleProfile = "top_management";
    roleBadgeTitle = "Pimpinan Kabinet";
    roleScopeSubtitle = `${formatRoleLabel(role)} • Seluruh Kabinet`;
  } else if (isSekum) {
    const sekumAsg = activeAssignments.find((a) => a.base_role === "sekum");
    orgRoleProfile = "sekum";
    roleBadgeTitle = sekumAsg?.position_title || "Sekretaris Umum";
    roleScopeSubtitle = "Administrasi & Persuratan";
  } else if (isBendum) {
    const bendumAsg = activeAssignments.find((a) => a.base_role === "bendum");
    orgRoleProfile = "bendum";
    roleBadgeTitle = bendumAsg?.position_title || "Bendahara Umum";
    roleScopeSubtitle = "Keuangan & Kas Kabinet";
  } else if (isKabid) {
    orgRoleProfile = "kabid";
    const fieldObj = store.fields.find((f) => f.id === managedFieldId);
    roleBadgeTitle = "Kepala Bidang";
    roleScopeSubtitle = fieldObj ? fieldObj.name : "Monitoring Bidang";
  } else if (isKakom) {
    orgRoleProfile = "kakom";
    const compObj = store.compartments.find((c) => c.id === managedCompartmentId);
    roleBadgeTitle = "Kepala Kompartemen";
    roleScopeSubtitle = compObj ? compObj.name : "Operasional Kompartemen";
  } else if (isPureProjectManager) {
    orgRoleProfile = "project_manager";
    const projObj = store.projects.find((p) => p.id === managedProjectIds[0]);
    roleBadgeTitle = "Pengelola Proker";
    roleScopeSubtitle = projObj ? projObj.name : "Workspace Proker";
  } else if (isStaff && canAccessOrganization) {
    orgRoleProfile = "staff";
    const compObj = store.compartments.find((c) => c.id === managedCompartmentId);
    roleBadgeTitle = "Staff Kompartemen";
    roleScopeSubtitle = compObj ? compObj.name : "Operasional Unit";
  }

  // Primary Workspace entry link
  let primaryWorkspaceHref: string | null = null;
  if (isPureProjectManager && managedProjectIds[0]) {
    primaryWorkspaceHref = `/workspace/projects/${managedProjectIds[0]}`;
  } else if (isKabid && managedFieldId) {
    primaryWorkspaceHref = `/workspace/${managedFieldId}`;
  } else if ((isKakom || isStaff) && managedCompartmentId) {
    primaryWorkspaceHref = `/workspace/${managedCompartmentId}`;
  } else if (assignedWorkspaces[0]) {
    primaryWorkspaceHref = assignedWorkspaces[0].href;
  }

  // Sponsor & Mitra Directory is open for Org roles, Project Managers & System Admin
  const canReadSponsors = canAccessOrganization || isPureProjectManager || isSystemAdmin;

  const allowedAreas: ("personal" | "organization" | "workspace" | "admin")[] = [];
  if (canAccessPersonal) allowedAreas.push("personal");
  if (canAccessOrganization) allowedAreas.push("organization");
  if (canAccessWorkspace) allowedAreas.push("workspace");
  if (canAccessAdmin) allowedAreas.push("admin");

  return {
    canAccessPersonal,
    canAccessKeanggotaan,
    canAccessOrganization,
    canAccessWorkspace,
    canAccessAdmin,
    orgRoleProfile,
    isPureProjectManager,
    roleBadgeTitle,
    roleScopeSubtitle,
    primaryWorkspaceHref,
    managedFieldId,
    managedCompartmentId,
    managedCompartmentIds,
    managedProjectIds,
    activeAssignments,
    isSekum,
    isBendum,
    isKakom,
    isKabid,
    isTopManagement,
    isSystemAdmin,
    canManageLetters: isSekum,
    canCreateLetter: isSekum || isKakom || isKabid || isStaff || hasManagedProjects,
    canReviewLetter: isSekum,
    canManageFinance: isBendum,
    canCreateFundRequest: isBendum || isKakom || isStaff || hasManagedProjects,
    canApproveFundRequest: isBendum,
    canDisburseFund: isBendum,
    canManageEvents,
    canVerifyTicketPayment,
    canScanAttendance,
    canReviewMedpart,
    canPublishMedpart,
    canCreateContent,
    canPublishContent,
    canManageCadres,
    canVerifyCadres,
    canManageBusinesses,
    canManagePartnerships,
    canReadSponsors,
    canManageFeedback,
    canReviewLPJ,
    assignedSpecialServices,
    serviceOwnerLabels,
    allowedAreas,
    assignedWorkspaces,
  };
}
