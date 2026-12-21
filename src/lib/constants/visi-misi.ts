import {
  GraduationCap,
  Handshake,
  Layers,
  Store,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface OfficialMissionItem {
  num: string;
  title: string;
  desc: string;
  icon: LucideIcon;
}

export const OFFICIAL_VISION =
  "Mewujudkan Lingkungan Kekeluargaan HIPMI PT Universitas Telkom sebagai Ekosistem Kewirausahaan Mahasiswa yang Berintegritas, Inklusif, Transparan, Berkelanjutan dalam Mencetak Entrepreneur Muda yang Bertumbuh, Berdaya Saing, dan Berdampak.";

export const OFFICIAL_MISSION_ITEMS: OfficialMissionItem[] = [
  {
    num: "01",
    title: "Pembinaan Kewirausahaan Berkelanjutan",
    desc: "Membangun pembinaan kewirausahaan berkelanjutan untuk mendorong kader memulai usaha dan mengembangkan bisnisnya.",
    icon: GraduationCap,
  },
  {
    num: "02",
    title: "Ekosistem & Kolaborasi Bisnis",
    desc: "Membangun ekosistem bisnis melalui kolaborasi antarkader, jejaring alumni, serta pendampingan dan promosi usaha kader.",
    icon: Store,
  },
  {
    num: "03",
    title: "Tata Kelola Digital & Akuntabel",
    desc: "Mewujudkan tata kelola organisasi yang profesional, transparan, dan akuntabel melalui digitalisasi administrasi, keuangan, pendataan, serta evaluasi organisasi.",
    icon: Layers,
  },
  {
    num: "04",
    title: "Sinergi Lintas Ekosistem",
    desc: "Membangun organisasi yang kolaboratif, progresif, dan berkelanjutan melalui sinergi dengan universitas, alumni, pengusaha, dan komunitas.",
    icon: Handshake,
  },
  {
    num: "05",
    title: "Pemberdayaan Masyarakat & UMKM",
    desc: "Memberdayakan masyarakat dan UMKM agar pertumbuhan ekonomi mahasiswa berdampak langsung bagi lingkungan sekitar.",
    icon: Users,
  },
];

