/**
 * Pure UI visual fallback helpers (gradients, badges, default icons)
 * used when database records do not yet have an uploaded R2 image.
 * Contains ZERO mock/dummy domain records.
 */

export interface VisualFallback {
  image: string;
  coverImage: string;
  gradient: string;
  badgeColor: string;
  accentHex: string;
  tag: string;
  priceDisplay: string;
  readTime: string;
  laurelBadge: string;
  certificateNumber: string;
  organizer: string;
  progressStage: string;
  progress: number;
}

const DEFAULT_COVER = "/assets/assets_logo/logo_hipmi.png";

export function getEventVisual(_id?: string): VisualFallback {
  return {
    image: DEFAULT_COVER,
    coverImage: DEFAULT_COVER,
    gradient: "from-[#3D0F16] via-[#5A1722] to-[#26090E]",
    badgeColor: "bg-brand-burgundy/10 text-brand-burgundy",
    accentHex: "#6F1D28",
    tag: "Event Resmi",
    priceDisplay: "Lihat Tiket",
    readTime: "3 mnt",
    laurelBadge: "Official Event",
    certificateNumber: "-",
    organizer: "HIPMI PT Telkom",
    progressStage: "Pelaksanaan",
    progress: 50,
  };
}

export function getArticleVisual(_id?: string): VisualFallback {
  return {
    image: DEFAULT_COVER,
    coverImage: DEFAULT_COVER,
    gradient: "from-[#4A1219] to-[#2A0A0F]",
    badgeColor: "bg-[#AF7D66]/15 text-[#6F4518]",
    accentHex: "#AF7D66",
    tag: "Berita",
    priceDisplay: "",
    readTime: "4 mnt baca",
    laurelBadge: "Redaksi",
    certificateNumber: "-",
    organizer: "Medkom HIPMI PT Telkom",
    progressStage: "Publikasi",
    progress: 100,
  };
}

export function getAchievementVisual(_id?: string): VisualFallback {
  return {
    image: DEFAULT_COVER,
    coverImage: DEFAULT_COVER,
    gradient: "from-[#3D0F16] to-[#7B2330]",
    badgeColor: "bg-amber-50 text-amber-800",
    accentHex: "#D4A359",
    tag: "Prestasi",
    priceDisplay: "",
    readTime: "2 mnt",
    laurelBadge: "Kader Berprestasi",
    certificateNumber: "Terverifikasi",
    organizer: "HIPMI PT Universitas Telkom",
    progressStage: "Terverifikasi",
    progress: 100,
  };
}

export function getFieldMeta(code?: string) {
  return {
    icon: DEFAULT_COVER,
    icon3D: DEFAULT_COVER,
    themeColor: {
      accent: "#6F1D28",
      bgBadge: "bg-brand-burgundy/10",
      textBadge: "text-brand-burgundy",
      border: "border-brand-burgundy/20",
    },
    accentHex: "#6F1D28",
    gradient: "from-[#3D0F16] to-[#6F1D28]",
    focusAreas: [] as string[],
    mandate: code ? `Bidang koordinasi ${code} HIPMI PT Telkom.` : "Bidang koordinasi HIPMI PT Telkom.",
    mandat: code ? `Bidang koordinasi ${code} HIPMI PT Telkom.` : "Bidang koordinasi HIPMI PT Telkom.",
    leaderInfo: {
      name: "Kepala Bidang",
      role: "Kepala Bidang",
      faculty: "Telkom University",
      quote: "",
    },
  };
}

export function getProjectVisual(_id?: string): VisualFallback {
  return {
    image: DEFAULT_COVER,
    coverImage: DEFAULT_COVER,
    gradient: "from-[#3D0F16] via-[#5A1722] to-[#1F070B]",
    badgeColor: "bg-brand-burgundy/10 text-brand-burgundy",
    accentHex: "#6F1D28",
    tag: "Program Kerja",
    priceDisplay: "",
    readTime: "3 mnt",
    laurelBadge: "Proker",
    certificateNumber: "-",
    organizer: "HIPMI PT Telkom",
    progressStage: "Pelaksanaan",
    progress: 50,
  };
}

export const BIDANG_ICONS: Record<string, string> = {};
