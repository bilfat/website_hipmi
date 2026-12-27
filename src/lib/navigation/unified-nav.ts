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

const ADMIN_SERVICE_LINK_REWRITES: Array<[string, string]> = [
  ["/organization/cms/achievements", "achievements"],
  ["/organization/cms/medpart", "medpart"],
  ["/organization/cms/articles", "articles"],
  ["/organization/cms/feedback", "feedback"],
  ["/organization/directory/businesses", "businesses"],
  ["/organization/directory/partnership-history", "companies/history"],
  ["/organization/directory/companies", "companies"],
  ["/organization/directory/cadres", "cadres"],
];

/**
 * Rewrites `/organization/(cms|directory)/*` hrefs into `/admin/cabinets/[cabinetId]/services/*`
 * when currently browsing inside the Admin Panel so navigation never drops out of Admin chrome.
 */
export function resolveServiceHref(pathname: string, orgHref: string): string {
  const match = pathname.match(/^\/admin\/cabinets\/([^/]+)/);
  if (!match || match[1] === "form") return orgHref;
  const cabinetId = match[1];
  if (orgHref === "/organization/directory/cadres") {
    return `/admin/cabinets/${cabinetId}/cadres`;
  }
  for (const [orgPrefix, adminKey] of ADMIN_SERVICE_LINK_REWRITES) {
    if (
      orgHref === orgPrefix ||
      orgHref.startsWith(`${orgPrefix}/`) ||
      orgHref.startsWith(`${orgPrefix}?`)
    ) {
      const rest = orgHref.slice(orgPrefix.length);
      return `/admin/cabinets/${cabinetId}/services/${adminKey}${rest}`;
    }
  }
  return orgHref;
}

/**
 * Builds the Admin Panel CeLOE-Style Horizontal Topbar navigation (when inside a selected cabinet).
 */
export function buildAdminCabinetTopNav(cabinetId: string): TopNavItem[] {
  return [
    { id: "adm-overview", label: "Ringkasan", href: `/admin/cabinets/${cabinetId}` },
    {
      id: "adm-structure",
      label: "Struktur & Akun",
      children: [
        {
          label: "Struktur & Jabatan",
          href: `/admin/cabinets/${cabinetId}/structure`,
          description: "Bidang, kompartemen & penempatan pimpinan unit",
        },
        {
          label: "Master Jabatan",
          href: `/admin/cabinets/${cabinetId}/structure?tab=positions`,
          description: "Daftar jabatan kabinet & level struktural",
        },
        {
          label: "Manajemen Pengguna",
          href: `/admin/cabinets/${cabinetId}/users`,
          description: "Daftar akun terdaftar, status verifikasi, NIM & e-KTA",
        },
        {
          label: "Hak Akses Admin",
          href: `/admin/cabinets/${cabinetId}/permissions`,
          description: "Kelola akun dengan otoritas system_admin",
        },
      ],
    },
    {
      id: "adm-services",
      label: "Layanan Khusus",
      children: [
        {
          label: "Atur Distribusi 7 Layanan",
          href: `/admin/cabinets/${cabinetId}/modules`,
          description: "Tetapkan kompartemen pemilik layanan & reviewer LPJ",
        },
        {
          label: "Database Kader (NIM)",
          href: `/admin/cabinets/${cabinetId}/cadres`,
          description: "Input NIM manual/Excel, verifikasi kader & e-KTA",
        },
        {
          label: "Kader Berprestasi",
          href: `/admin/cabinets/${cabinetId}/services/achievements`,
          description: "Catat, verifikasi & publish prestasi kader",
        },
        {
          label: "Media Partner",
          href: `/admin/cabinets/${cabinetId}/services/medpart`,
          description: "Paket medpart, review pengajuan & bukti bayar",
        },
        {
          label: "Berita & Artikel",
          href: `/admin/cabinets/${cabinetId}/services/articles`,
          description: "Kelola & publikasikan warta kegiatan HIPMI",
        },
        {
          label: "Kotak Suara",
          href: `/admin/cabinets/${cabinetId}/services/feedback`,
          description: "Pantau & tindak lanjuti aspirasi masuk",
        },
        {
          label: "Bisnis Kader",
          href: `/admin/cabinets/${cabinetId}/services/businesses`,
          description: "Kurasi & publikasikan etalase usaha kader",
        },
        {
          label: "Sponsor & Mitra",
          href: `/admin/cabinets/${cabinetId}/services/companies`,
          description: "Direktori mitra sponsor & kontak PIC privat",
        },
      ],
    },
    {
      id: "adm-system",
      label: "Sistem",
      children: [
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

function buildSpecialServiceTopNavItem(
  permissions: ResolvedPermissions,
  options: {
    singleIdPrefix: string;
    multiId: string;
    singleLabel: string;
    multiLabelPrefix: string;
    description: (svcKey: (typeof SPECIAL_SERVICES_CATALOG)[number]["key"]) => string;
  }
): TopNavItem | null {
  const ownedServices = SPECIAL_SERVICES_CATALOG.filter((s) =>
    permissions.assignedSpecialServices.includes(s.key)
  );
  if (ownedServices.length === 0) return null;

  if (ownedServices.length === 1) {
    const svc = ownedServices[0];
    return {
      id: `${options.singleIdPrefix}-${svc.key}`,
      label: options.singleLabel,
      children: [
        {
          label: svc.shortLabel,
          href: svc.href,
          description: options.description(svc.key),
        },
      ],
    };
  }

  return {
    id: options.multiId,
    label: `${options.multiLabelPrefix} (${ownedServices.length})`,
    children: ownedServices.map((s) => ({
      label: s.shortLabel,
      href: s.href,
      description: options.description(s.key),
    })),
  };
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
    const firstProjId = permissions.managedProjectIds[0] ?? null;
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
            href: firstProjId ? `/workspace/projects/${firstProjId}` : "/personal/dashboard",
          };

    return [
      prokerItem,
      {
        id: "kegiatan-kalender",
        label: "Kegiatan & Kalender",
        href: "/organization/calendar",
      },
      {
        id: "mitra",
        label: "Sponsor",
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
      {
        id: "keuangan",
        label: "Keuangan",
        children: [
          {
            label: "Buku Kas Kabinet",
            href: "/organization/finance",
            description: "Saldo kas pusat, pemasukan & mutasi unit",
          },
          {
            label: "Kas Pengurus",
            href: "/organization/finance/kas",
            description: "Pantau iuran & termin 1–3 seluruh pengurus",
          },
          {
            label: "Keuangan Proker & Unit",
            href: "/organization/finance/units",
            description: "Pantau kas & bukti transaksi Proker, Kompartemen & Bidang",
          },
          {
            label: "Audit Tiket Event",
            href: "/organization/finance/revenue",
            description: "Rekap pendapatan tiket event per Proker & Unit",
          },
          {
            label: "Audit Medpart Berbayar",
            href: "/organization/finance/medpart",
            description: "Rekap pemasukan paket berbayar Media Partner",
          },
        ],
      },
      {
        id: "agenda-laporan",
        label: "Agenda & Laporan",
        children: [
          {
            label: "Kegiatan & Kalender",
            href: "/organization/calendar",
            description: "Pleno, Rasken, Radiv & agenda semua Proker/Unit",
          },
          {
            label: "Pantau Event & Tiket",
            href: "/organization/events",
            description: "Pantau event publik/privat & data peserta",
          },
          {
            label: "Template Surat",
            href: "/organization/documents",
            description: "Template & tautan surat resmi kabinet",
          },
          {
            label: "Statistik & Laporan",
            href: "/organization/reports",
            description: "Rekap kinerja proker, keuangan & PDF/Excel",
          },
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
      { id: "persuratan-lpj", label: "Persuratan & LPJ", href: "/organization/correspondence" },
      { id: "template-surat", label: "Template Surat", href: "/organization/documents" },
      { id: "kalender", label: "Kalender", href: "/organization/calendar" },
      {
        id: "pantau-sekum",
        label: "Pantau",
        children: [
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
      {
        id: "buku-kas",
        label: "Buku Kas",
        children: [
          {
            label: "Buku Kas Kabinet",
            href: "/organization/finance",
            description: "Pemasukan, pengeluaran & kirim dana pusat",
          },
          {
            label: "Kas Pengurus",
            href: "/organization/finance/kas",
            description: "Tarif tahunan per role, termin 1-3, QRIS & verifikasi iuran",
          },
        ],
      },
      { id: "audit-event", label: "Audit Event", href: "/organization/finance/revenue" },
      { id: "audit-medpart", label: "Audit Medpart", href: "/organization/finance/medpart" },
      { id: "keuangan-unit", label: "Keuangan Unit", href: "/organization/finance/units" },
      { id: "laporan", label: "Laporan", href: "/organization/finance/reports" },
      {
        id: "lainnya-bendum",
        label: "Lainnya",
        children: [
          { label: "Kalender Organisasi", href: "/organization/calendar", description: "Jadwal rapat & kegiatan kabinet" },
          { label: "Sponsor & Mitra", href: "/organization/directory/companies", description: "Referensi sponsor & mitra" },
        ],
      },
    ];
  }

  // 6. Kepala Bidang (Kabid) — Aligned clean structure (Unit Admin dropdown, inherited Layanan Bidang, Proker monitor, Event, Kegiatan & Kalender, Sponsor)
  if (profile === "kabid") {
    const fieldId = permissions.managedFieldId;
    const fieldServiceItem = buildSpecialServiceTopNavItem(permissions, {
      singleIdPrefix: "svc-kabid",
      multiId: "layanan-bidang-kabid",
      singleLabel: "Layanan Bidang",
      multiLabelPrefix: "Layanan Bidang",
      description: (svcKey) => {
        const owner = permissions.serviceOwnerLabels?.[svcKey];
        return owner && owner !== "Belum ditetapkan"
          ? `Layanan kompartemen bawahan (${owner}) • Pantau & kelola`
          : "Fitur layanan khusus kompartemen di bawah naungan bidang";
      },
    });

    const kabidItems: TopNavItem[] = [
      { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
      {
        id: "pengelolaan-proker",
        label: "Kompartemen & Proker",
        href: fieldId ? `/workspace/${fieldId}` : "/organization/structure",
      },
      {
        id: "administrasi-bidang",
        label: "Administrasi Bidang",
        children: [
          {
            label: "Surat & LPJ Bidang",
            href: "/organization/correspondence?scope=unit",
            description: "Surat bidang serta pantauan surat kompartemen & proker bawahan",
          },
          {
            label: "Keuangan Bidang",
            href: "/organization/finance?scope=unit",
            description: "Kas bidang serta pantauan keuangan kompartemen & proker bawahan",
          },
        ],
      },
    ];

    if (fieldServiceItem) {
      kabidItems.push(fieldServiceItem);
    }

    kabidItems.push(
      { id: "event-bidang", label: "Event", href: "/organization/events?scope=unit" },
      { id: "kegiatan-kalender", label: "Kegiatan & Kalender", href: "/organization/calendar" },
      { id: "sponsor", label: "Sponsor", href: "/organization/directory/companies" }
    );

    return kabidItems;
  }

  // 7. Kepala Kompartemen (Kakom — Cleanly separated Unit Admin vs Proker management + Admin-assigned Special Services)
  if (profile === "kakom") {
    const compId = permissions.managedCompartmentId;
    const kakomServiceItem = buildSpecialServiceTopNavItem(permissions, {
      singleIdPrefix: "svc",
      multiId: "layanan-unit-kakom",
      singleLabel: "Layanan Unit",
      multiLabelPrefix: "Layanan Unit",
      description: () => "Fitur layanan khusus yang diberikan akses oleh Admin",
    });

    const kakomItems: TopNavItem[] = [
      { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
      {
        id: "pengelolaan-proker",
        label: "Pengelolaan Proker",
        href: compId ? `/workspace/${compId}` : "/organization/structure",
      },
      {
        id: "staff-kompartemen",
        label: "Staff Kompartemen",
        href: "/organization/staff",
      },
      {
        id: "administrasi-unit",
        label: "Administrasi Unit",
        children: [
          {
            label: "Surat & LPJ Kompartemen",
            href: "/organization/correspondence?scope=unit",
            description: "Pengajuan surat & LPJ khusus kompartemen ini",
          },
          {
            label: "Keuangan Kompartemen",
            href: "/organization/finance?scope=unit",
            description: "Catatan pemasukan, pengeluaran & kas khusus kompartemen ini",
          },
        ],
      },
    ];

    if (kakomServiceItem) {
      kakomItems.push(kakomServiceItem);
    }

    kakomItems.push(
      { id: "event-unit", label: "Event", href: "/organization/events?scope=unit" },
      { id: "kegiatan-kalender", label: "Kegiatan & Kalender", href: "/organization/calendar" },
      { id: "sponsor", label: "Sponsor", href: "/organization/directory/companies" }
    );

    return kakomItems;
  }

  // 8. Staff Organisasi (Mirrors Kakom's clean unit separation & syncs seamlessly with compartment data)
  const compId = permissions.managedCompartmentId;
  const staffServiceItem = buildSpecialServiceTopNavItem(permissions, {
    singleIdPrefix: "svc",
    multiId: "layanan-unit-staff",
    singleLabel: "Layanan Unit",
    multiLabelPrefix: "Layanan Unit",
    description: () => "Fitur layanan khusus kompartemen dari Admin",
  });

  const staffItems: TopNavItem[] = [
    { id: "dashboard", label: "Dashboard", href: "/organization/dashboard" },
    {
      id: "kompartemen-proker",
      label: "Kompartemen & Proker",
      href: compId ? `/workspace/${compId}` : "/organization/structure",
    },
    {
      id: "staff-kompartemen",
      label: "Staff Kompartemen",
      href: "/organization/staff",
    },
    {
      id: "administrasi-unit",
      label: "Administrasi Unit",
      children: [
        {
          label: "Surat & LPJ Kompartemen",
          href: "/organization/correspondence?scope=unit",
          description: "Ajukan & pantau persuratan kompartemen bersama Kakom",
        },
        {
          label: "Keuangan Kompartemen",
          href: "/organization/finance?scope=unit",
          description: "Catat pemasukan, pengeluaran & kas kompartemen",
        },
      ],
    },
  ];

  if (staffServiceItem) {
    staffItems.push(staffServiceItem);
  }

  staffItems.push(
    { id: "event-unit", label: "Event", href: "/organization/events?scope=unit" },
    { id: "kegiatan-kalender", label: "Kegiatan & Kalender", href: "/organization/calendar" },
    { id: "sponsor", label: "Sponsor", href: "/organization/directory/companies" }
  );

  return staffItems;
}

/**
 * Resolves the single best-matching navigation href so parent routes like
 * `/organization/finance` never remain highlighted alongside child routes
 * like `/organization/finance/kas`.
 */
export function resolveActiveNavHref(
  items: TopNavItem[],
  pathname: string,
  search = "",
  options?: { adminCabinetId?: string | null },
): string | null {
  const cabId = options?.adminCabinetId ?? null;
  const currentParams = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const currentTab = currentParams.get("tab");

  const candidates: string[] = [];
  for (const item of items) {
    if (item.href) candidates.push(item.href);
    if (item.children) {
      for (const child of item.children) {
        candidates.push(child.href);
      }
    }
  }

  let bestHref: string | null = null;
  let bestScore = -1;

  for (const href of candidates) {
    const [cleanHref, queryPart] = href.split("?");
    let score = -1;

    if (queryPart) {
      const expected = new URLSearchParams(queryPart);
      let allMatch = true;
      let hasExplicitConflict = false;
      for (const [k, v] of expected.entries()) {
        const actual = currentParams.get(k);
        if (actual !== v) {
          allMatch = false;
          if (actual !== null) {
            hasExplicitConflict = true;
            break;
          }
        }
      }
      if (hasExplicitConflict) continue;
      if (allMatch) {
        if (pathname === cleanHref) {
          score = 2000 + cleanHref.length + queryPart.length;
        } else if (pathname.startsWith(cleanHref + "/")) {
          score = 500 + cleanHref.length + queryPart.length;
        }
      } else {
        // Fallback when visiting a unit-scoped route or subpage (e.g. /organization/events/[id])
        // without the query string present on the link.
        if (pathname === cleanHref) {
          score = 450 + cleanHref.length;
        } else if (pathname.startsWith(cleanHref + "/")) {
          score = 250 + cleanHref.length;
        }
      }
    } else {
      if (cabId && cleanHref === `/admin/cabinets/${cabId}/structure`) {
        if (pathname === cleanHref && currentTab !== "positions") {
          score = 1000 + cleanHref.length;
        }
      } else if (pathname === cleanHref) {
        score = 1000 + cleanHref.length;
      } else if (
        cleanHref === "/personal/dashboard" &&
        pathname === "/personal"
      ) {
        score = 1000 + cleanHref.length;
      } else if (
        cabId &&
        cleanHref === `/admin/cabinets/${cabId}/cadres` &&
        (pathname.startsWith(`/admin/cabinets/${cabId}/services/cadres`) ||
          pathname.startsWith("/organization/directory/cadres"))
      ) {
        score = 600 + cleanHref.length;
      } else if (
        cleanHref === "/organization/finance" &&
        pathname.startsWith("/organization/finance/transactions")
      ) {
        score = 500 + cleanHref.length;
      } else if (
        cleanHref === "/organization/dashboard" ||
        cleanHref === "/personal/dashboard" ||
        cleanHref === "/admin/cabinets" ||
        (cabId && cleanHref === `/admin/cabinets/${cabId}`) ||
        (cabId && cleanHref === `/admin/cabinets/${cabId}/structure`)
      ) {
        score = -1;
      } else if (
        cleanHref.startsWith("/workspace/projects/") &&
        pathname.startsWith("/workspace/projects/")
      ) {
        score = 400 + cleanHref.length;
      } else if (
        cleanHref.startsWith("/workspace/") &&
        !cleanHref.startsWith("/workspace/projects/") &&
        pathname.startsWith("/workspace/projects/")
      ) {
        score = 200 + cleanHref.length;
      } else if (
        cleanHref.startsWith("/workspace/") &&
        !cleanHref.startsWith("/workspace/projects/") &&
        pathname.startsWith("/workspace/")
      ) {
        score = 150 + cleanHref.length;
      } else if (pathname.startsWith(cleanHref + "/")) {
        score = 300 + cleanHref.length;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestHref = href;
    }
  }

  return bestHref;
}
