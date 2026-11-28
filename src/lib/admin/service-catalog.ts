import { MockStoreData, SpecialServiceKey, CabinetServiceAssignment } from "@/types/domain";

export interface SpecialServiceMeta {
  key: SpecialServiceKey;
  title: string;
  shortLabel: string;
  href: string;
  description: string;
  includedCapabilities: string[];
  defaultCompartmentId: string;
  monitoringNote: string;
}

export const SPECIAL_SERVICES_CATALOG: SpecialServiceMeta[] = [
  {
    key: "cadres",
    title: "Database Kader & Rekam Jejak",
    shortLabel: "Database Kader",
    href: "/organization/directory/cadres",
    description:
      "Pengelolaan penuh data keanggotaan kader HIPMI Telkom, verifikasi NIM, nomor e-KTA, serta pemantauan rekam jejak proker, kegiatan, bisnis, dan prestasi.",
    includedCapabilities: [
      "Tambah, Edit & Hapus data kader",
      "Verifikasi NIM & terbit nomor e-KTA",
      "Lihat rekam jejak lengkap 7-tab kader",
    ],
    defaultCompartmentId: "comp-demo-01", // Kaderisasi / PSDM
    monitoringNote: "Dipantau (Read-Only) oleh Pimpinan Kabinet, Sekum, & Kabid induk",
  },
  {
    key: "achievements",
    title: "Kader Berprestasi",
    shortLabel: "Kader Berprestasi",
    href: "/organization/cms/achievements",
    description:
      "Pencatatan, verifikasi, dan publikasi prestasi kompetisi bisnis & inovasi kader (mendukung multi-kader/tim) ke portal publik Karya Kader.",
    includedCapabilities: [
      "Catat, Edit & Hapus data prestasi",
      "Verifikasi & Publish langsung ke portal publik",
      "Penautan prestasi ke banyak kader sekaligus",
    ],
    defaultCompartmentId: "comp-demo-02", // Medkom / Publikasi
    monitoringNote: "Dipantau (Read-Only) oleh Pimpinan Kabinet & Kabid induk",
  },
  {
    key: "medpart",
    title: "Media Partner (Gratis & Berbayar)",
    shortLabel: "Media Partner",
    href: "/organization/cms/medpart",
    description:
      "Pengaturan jenis paket Medpart gratis maupun berbayar beserta harga, benefit & QRIS, verifikasi bukti bayar, serta publikasi manual.",
    includedCapabilities: [
      "Buat & atur paket Medpart (gratis/berbayar, harga, benefit, QRIS)",
      "Review pengajuan & verifikasi bukti bayar eksternal",
      "Publikasi manual materi Media Partner",
    ],
    defaultCompartmentId: "comp-demo-02",
    monitoringNote: "Dipantau oleh Pimpinan Kabinet & Bendum (rekap pendapatan)",
  },
  {
    key: "articles",
    title: "Berita & Artikel Organisasi",
    shortLabel: "Berita & Artikel",
    href: "/organization/cms/articles",
    description:
      "Redaksi penuh penulisan, penyuntingan, penghapusan, dan penayangan berita kegiatan serta artikel wirausaha ke portal Berita publik.",
    includedCapabilities: [
      "Tulis, Edit & Hapus berita/artikel",
      "Atur kategori, ringkasan & gambar cover",
      "Publish & Unpublish ke portal Berita publik",
    ],
    defaultCompartmentId: "comp-demo-02",
    monitoringNote: "Dipantau (Read-Only) oleh Pimpinan Kabinet, Sekum, & Kabid induk",
  },
  {
    key: "feedback",
    title: "Kotak Suara (Aspirasi Privat)",
    shortLabel: "Kotak Suara",
    href: "/organization/cms/feedback",
    description:
      "Pengelolaan inbox aspirasi, kritik, dan saran tertutup mahasiswa Telkom University dengan perlindungan privasi pengirim.",
    includedCapabilities: [
      "Baca & telaah aspirasi masuk secara privat",
      "Arahkan tiket aspirasi ke unit berwenang",
      "Catat tindak lanjut internal & tutup tiket",
    ],
    defaultCompartmentId: "comp-demo-01",
    monitoringNote: "Dipantau (Read-Only) oleh Pimpinan Kabinet & Sekum",
  },
  {
    key: "businesses",
    title: "Pengelolaan & Kurasi Bisnis Kader",
    shortLabel: "Bisnis Kader",
    href: "/organization/directory/businesses",
    description:
      "Kurasi, verifikasi, revisi, dan publikasi portofolio usaha/startup milik kader terverifikasi ke halaman publik Bisnis Kader.",
    includedCapabilities: [
      "Review & verifikasi pengajuan bisnis kader",
      "Minta revisi atau setujui kelayakan usaha",
      "Publish & Unpublish etalase Bisnis Kader",
    ],
    defaultCompartmentId: "comp-demo-03", // Eksternal / Kewirausahaan
    monitoringNote: "Dipantau (Read-Only) oleh Pimpinan Kabinet & Kabid induk",
  },
  {
    key: "companies",
    title: "Database Perusahaan, Sponsor & Mitra",
    shortLabel: "Sponsor & Mitra",
    href: "/organization/directory/companies",
    description:
      "Pengelolaan relasi perusahaan, sponsor, vendor, kontak PIC privat, dan riwayat kerja sama organisasi lintas proker.",
    includedCapabilities: [
      "Tambah, Edit & Hapus data perusahaan/mitra",
      "Kelola kontak PIC privat & catatan interaksi",
      "Referensi daftar sponsor terbuka (Read-Only) untuk seluruh pengurus & Proker",
    ],
    defaultCompartmentId: "comp-demo-03",
    monitoringNote: "Daftar referensi terbuka (Read-Only) bagi semua pengurus & Pengelola Proker",
  },
];

export function getCabinetServiceAssignment(
  store: MockStoreData,
  cabinetId?: string
): CabinetServiceAssignment {
  const activeCab =
    (cabinetId ? store.cabinets.find((c) => c.id === cabinetId) : null) ||
    store.cabinets.find((c) => c.status === "active") ||
    store.cabinets[0];
  const resolvedCabId = activeCab?.id || "cab-arthakarsa-2627";

  const existing = (store.cabinet_service_assignments || []).find(
    (a) => a.cabinet_id === resolvedCabId
  );

  // Resolve safe fallback compartment IDs from store.compartments matching realistic unit names
  const comps = store.compartments.filter((c) => c.cabinet_id === resolvedCabId);
  const findComp = (keyword: string, fallbackIdx: number) =>
    comps.find((c) => c.name.toLowerCase().includes(keyword))?.id ||
    comps[fallbackIdx]?.id ||
    comps[0]?.id ||
    store.compartments[0]?.id ||
    "comp-demo-01";

  const compKaderisasi = findComp("kaderisasi", 0);
  const compMedia = findComp("media", 6);
  const compBisnis = findComp("bisnis", 2);
  const compKemitraan = findComp("kemitraan", 5);

  const defaultOwners: Record<SpecialServiceKey, string> = {
    cadres: compKaderisasi,
    feedback: compKaderisasi,
    achievements: compMedia,
    medpart: compMedia,
    articles: compMedia,
    businesses: compBisnis,
    companies: compKemitraan,
  };

  if (existing) {
    return {
      cabinet_id: resolvedCabId,
      service_owners: { ...defaultOwners, ...existing.service_owners },
      lpj_reviewer_scope: existing.lpj_reviewer_scope || "both",
      updated_at: existing.updated_at,
    };
  }

  return {
    cabinet_id: resolvedCabId,
    service_owners: defaultOwners,
    lpj_reviewer_scope: "both",
  };
}
