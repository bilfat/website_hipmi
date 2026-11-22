import { ResolvedPermissions } from "@/lib/auth/permission-resolver";
import { SPECIAL_SERVICES_CATALOG } from "@/lib/admin/service-catalog";

export interface TopNavSubItem {
  label: string;
  href: string;
  description?: string;
}

export interface TopNavItem {
  id: string;
  label: string;
  href?: string;
  children?: TopNavSubItem[];
}

/**
 * Builds the Admin Panel CeLOE-Style Horizontal Topbar navigation (when inside a selected cabinet).
 */
export function buildAdminCabinetTopNav(cabinetId: string): TopNavItem[] {
  return [
    { id: "adm-overview", label: "Ringkasan", href: `/admin/cabinets/${cabinetId}` },
    { id: "adm-structure", label: "Struktur & Jabatan", href: `/admin/cabinets/${cabinetId}/structure` },
    { id: "adm-users", label: "Pengguna & Kader", href: `/admin/cabinets/${cabinetId}/users` },
    { id: "adm-services", label: "7 Layanan", href: `/admin/cabinets/${cabinetId}/modules` },
    { id: "adm-audit", label: "Audit", href: `/admin/cabinets/${cabinetId}/audit` },
    {
      id: "adm-system",
      label: "Arsip & Sistem",
      children: [
        {
          label: "Hak Akses Admin",
          href: `/admin/cabinets/${cabinetId}/permissions`,
          description: "Kelola akun dengan otoritas system_admin",
        },
        {
          label: "Arsip & Tutup Kabinet",
          href: `/admin/cabinets/${cabinetId}/archive`,
          description: "Validasi kesiapan & penguncian arsip periode",
        },
        {
          label: "Kembali ke Pusat Kabinet",
          href: "/admin/cabinets",
          description: "Lihat & pilih kabinet lain (Aktif & Arsip)",
        },
      ],
    },
  ];
}

/**
 * Builds the 100% STABLE role-based Topbar navigation (Opsi A: CeLOE LMS x HIPMI Editorial).
 * Automatically reflects live Admin 7-Special-Service compartment assignments!
 */
export function buildUnifiedTopNav(permissions: ResolvedPermissions): TopNavItem[] {
  const profile = permissions.orgRoleProfile;

  // 1. Mahasiswa Biasa / Kader Non-Pengurus (Personal Only)
  if (!permissions.canAccessOrganization && !permissions.isPureProjectManager) {
    const items: TopNavItem[] = [
      { id: "dashboard", label: "Dashboard", href: "/personal/dashboard" },
      { id: "aktivitas", label: "Aktivitas Saya", href: "/personal/aktivitas" },
    ];
    if (permissions.canAccessKeanggotaan) {
      items.push({ id: "keanggotaan", label: "Keanggotaan", href: "/personal/keanggotaan" });
    }
    return items;
  }

  // 2. Pengelola Proker Murni (Isolated from Organization Operational Menus)
  if (permissions.isPureProjectManager || profile === "project_manager") {
    const firstProjId = permissions.managedProjectIds[0] || "proj-business-expo";
    const projWorkspaces = permissions.assignedWorkspaces.filter((w) => w.type === "project");

    const prokerItem: TopNavItem =
      projWorkspaces.length > 1
        ? {
            id: "proker-saya",
            label: "Proker Saya",
            children: projWorkspaces.map((w) => ({
              label: w.name,
              href: w.href,
              description: "Workspace Project 360",
            })),
          }
        : {
            id: "proker-saya",
            label: "Proker Saya",
            href: `/workspace/projects/${firstProjId}`,
          };

    return [
      prokerItem,
      { id: "kalender", label: "Kalender", href: `/workspace/${firstProjId}/calendar` },
      {
        id: "mitra",
        label: "Sponsor & Mitra",
        href: "/organization/directory/companies",
      },
    ];
  }

  // 3. Pimpinan Kabinet (Ketum, Waketum, Sekjen)
  if (profile === "top_management") {
    return [
      { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
      { id: "proker-unit", label: "Proker & Unit", href: "/organization/structure" },
      { id: "persuratan", label: "Persuratan", href: "/organization/correspondence" },
      { id: "keuangan", label: "Keuangan", href: "/organization/finance" },
      {
        id: "agenda-laporan",
        label: "Agenda & Laporan",
        children: [
          { label: "Action Center", href: "/organization/action-center", description: "Antrean tindak lanjut lintas modul" },
          { label: "Kalender Organisasi", href: "/organization/calendar", description: "Pleno, rapat & pengumuman 00.01 WIB" },
          { label: "Agenda & Event", href: "/organization/events", description: "Publikasi event, tiket & presensi" },
          { label: "Dokumen & LPJ", href: "/organization/documents", description: "Arsip dokumen & LPJ 7-bab" },
          { label: "Statistik & Laporan", href: "/organization/reports", description: "Rekap kinerja PDF & Excel" },
        ],
      },
      {
        id: "layanan-khusus",
        label: "7 Layanan",
        children: SPECIAL_SERVICES_CATALOG.map((svc) => ({
          label: svc.shortLabel,
          href: svc.href,
          description: `Dikelola: ${permissions.serviceOwnerLabels[svc.key] || "Unit Organisasi"}`,
        })),
      },
    ];
  }

  // 4. Sekretaris Umum (Sekum)
  if (profile === "sekum") {
    return [
      { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
      { id: "persuratan", label: "Persuratan", href: "/organization/correspondence" },
      { id: "dokumen-lpj", label: "Dokumen & LPJ", href: "/organization/documents" },
      { id: "kalender", label: "Kalender", href: "/organization/calendar" },
      {
        id: "pantau-sekum",
        label: "Pantau",
        children: [
          { label: "Action Center (Surat)", href: "/organization/action-center", description: "Antrean review & nomor surat" },
          { label: "Struktur & Unit", href: "/organization/structure", description: "Susunan bidang, kompartemen & proker" },
          { label: "Database Kader", href: "/organization/directory/cadres", description: `Dikelola: ${permissions.serviceOwnerLabels.cadres}` },
          { label: "Berita & Artikel", href: "/organization/cms/articles", description: `Dikelola: ${permissions.serviceOwnerLabels.articles}` },
          { label: "Kotak Suara", href: "/organization/cms/feedback", description: `Dikelola: ${permissions.serviceOwnerLabels.feedback}` },
          { label: "Sponsor & Mitra", href: "/organization/directory/companies", description: "Referensi mitra eksternal" },
        ],
      },
    ];
  }

  // 5. Bendahara Umum (Bendum)
  if (profile === "bendum") {
    return [
      { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
      { id: "buku-kas", label: "Buku Kas", href: "/organization/finance" },
      { id: "rab", label: "Pengajuan RAB", href: "/organization/finance/requests" },
      { id: "pendapatan", label: "Pendapatan", href: "/organization/finance/revenue" },
      { id: "laporan", label: "Laporan", href: "/organization/finance/reports" },
      {
        id: "lainnya-bendum",
        label: "Lainnya",
        children: [
          { label: "Action Center (RAB)", href: "/organization/action-center", description: "Antrean review & pencairan dana" },
          { label: "Kalender Organisasi", href: "/organization/calendar", description: "Jadwal rapat & kegiatan kabinet" },
          { label: "Media Partner (Berbayar)", href: "/organization/cms/medpart", description: `Dikelola: ${permissions.serviceOwnerLabels.medpart}` },
          { label: "Sponsor & Mitra", href: "/organization/directory/companies", description: "Referensi sponsor & mitra" },
        ],
      },
    ];
  }

  // 6. Kepala Bidang (Kabid)
  if (profile === "kabid") {
    const fieldId = permissions.managedFieldId || "field-demo-01";
    return [
      { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
      { id: "bidang-proker", label: "Bidang & Proker", href: `/workspace/${fieldId}` },
      { id: "persuratan", label: "Persuratan", href: "/organization/correspondence" },
      { id: "keuangan", label: "Keuangan", href: "/organization/finance" },
      {
        id: "lainnya-kabid",
        label: "Lainnya",
        children: [
          { label: "Kalender Organisasi", href: "/organization/calendar", description: "Kalender bertingkat & rapat" },
          { label: "Agenda & Event", href: "/organization/events", description: "Pantau event & presensi bidang" },
          { label: "Dokumen & LPJ", href: "/organization/documents", description: "Arsip dokumen & LPJ proker" },
          { label: "Struktur Kabinet", href: "/organization/structure", description: "Hierarki organisasi kabinet" },
          { label: "Sponsor & Mitra", href: "/organization/directory/companies", description: "Referensi sponsor & mitra" },
        ],
      },
    ];
  }

  // 7. Kepala Kompartemen (Kakom — Automatically gets assigned Special Service(s) from Admin!)
  if (profile === "kakom") {
    const compId = permissions.managedCompartmentId || "comp-demo-01";
    const ownedServices = SPECIAL_SERVICES_CATALOG.filter((s) =>
      permissions.assignedSpecialServices.includes(s.key)
    );

    const kakomItems: TopNavItem[] = [
      { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
      { id: "proker-pleno", label: "Proker & Pleno", href: `/workspace/${compId}` },
      { id: "persuratan", label: "Persuratan", href: "/organization/correspondence" },
      { id: "keuangan", label: "Keuangan", href: "/organization/finance" },
    ];

    if (ownedServices.length === 1) {
      kakomItems.push({
        id: `svc-${ownedServices[0].key}`,
        label: ownedServices[0].shortLabel,
        href: ownedServices[0].href,
      });
    } else if (ownedServices.length > 1) {
      kakomItems.push({
        id: "layanan-unit-kakom",
        label: `Layanan Unit (${ownedServices.length})`,
        children: ownedServices.map((s) => ({
          label: s.shortLabel,
          href: s.href,
          description: "Hak kelola penuh All-in-One oleh Admin",
        })),
      });
    }

    kakomItems.push({
      id: "kalender-event-kakom",
      label: "Kalender & Event",
      children: [
        { label: "Pleno & Notulensi Unit", href: `/workspace/${compId}/pleno`, description: "Notulensi rapat pleno kompartemen" },
        { label: "Kalender Organisasi", href: "/organization/calendar", description: "Jadwal pleno & agenda bertingkat" },
        { label: "Agenda & Event Unit", href: "/organization/events", description: "Buat & kelola event publik/internal" },
        { label: "Dokumen & LPJ", href: "/organization/documents", description: "Arsip & LPJ 7-bab proker" },
        { label: "Sponsor & Mitra", href: "/organization/directory/companies", description: "Referensi sponsor & mitra acara" },
      ],
    });

    return kakomItems;
  }

  // 8. Staff Organisasi (Dynamically receives Special Service(s) assigned to their compartment by Admin!)
  const items: TopNavItem[] = [
    { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
  ];

  if (permissions.managedCompartmentId) {
    items.push({
      id: "kompartemen",
      label: "Kompartemen",
      href: `/workspace/${permissions.managedCompartmentId}`,
    });
  }

  items.push({ id: "kalender", label: "Kalender", href: "/organization/calendar" });

  // Collect exact assigned services (from Admin's 7 Services assignment + legacy permissions)
  const assignedServices: TopNavSubItem[] = [];
  const addedHrefs = new Set<string>();
  const pushService = (label: string, href: string, description?: string) => {
    if (addedHrefs.has(href)) return;
    addedHrefs.add(href);
    assignedServices.push({ label, href, description });
  };

  SPECIAL_SERVICES_CATALOG.forEach((svc) => {
    if (permissions.assignedSpecialServices.includes(svc.key) && svc.key !== "companies") {
      pushService(svc.shortLabel, svc.href, "Paket layanan penuh ditugaskan Admin");
    }
  });

  if (permissions.canManageCadres) pushService("Database Kader", "/organization/directory/cadres");
  if (permissions.canManageBusinesses) pushService("Bisnis Kader", "/organization/directory/businesses");
  if (permissions.canReviewMedpart || permissions.canPublishMedpart) {
    pushService("Media Partner", "/organization/cms/medpart");
  }
  if (permissions.canCreateContent || permissions.canPublishContent) {
    pushService("Berita & Artikel", "/organization/cms/articles");
    pushService("Kader Berprestasi", "/organization/cms/achievements");
  }
  if (permissions.canManageFeedback) pushService("Kotak Suara", "/organization/cms/feedback");
  if (permissions.canManageEvents || permissions.canVerifyTicketPayment || permissions.canScanAttendance) {
    pushService("Agenda & Event", "/organization/events");
  }
  if (permissions.canCreateLetter) pushService("Persuratan", "/organization/correspondence");
  if (permissions.canCreateFundRequest) pushService("Keuangan", "/organization/finance");
  if (permissions.canReviewLPJ) pushService("Review LPJ", "/organization/lpj");

  if (assignedServices.length <= 2) {
    assignedServices.forEach((svc) => {
      items.push({ id: svc.href, label: svc.label, href: svc.href });
    });
  } else {
    items.push({
      id: "layanan-unit-staff",
      label: `Layanan Unit (${assignedServices.length})`,
      children: assignedServices,
    });
  }

  items.push({
    id: "mitra",
    label: "Sponsor & Mitra",
    href: "/organization/directory/companies",
  });

  return items;
}
