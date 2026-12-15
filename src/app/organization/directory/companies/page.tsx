"use client";

import { useMemo, useRef, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeCompanyFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CompanyPartner } from "@/types/domain";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Handshake,
  Info,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
} from "lucide-react";

interface CompanyImportStagingRow {
  id: string;
  rowNumber: number;
  category: string;
  name: string;
  social_media_url: string;
  email: string;
  whatsapp_number: string;
  address: string;
  pic_private_name: string;
  issue?: {
    reason: string;
    message: string;
  };
}

function normalizeNameClient(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export default function CompaniesAndSponsorsPage() {
  const { store, permissions, patchPayload } = useAppData();
  const canManage = Boolean(permissions?.canManagePartnerships);
  const canSeePic = Boolean(canManage || permissions?.isTopManagement);

  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState<CompanyPartner | null>(null);
  const [editingCompany, setEditingCompany] = useState<CompanyPartner | null>(null);
  const [newHistoryNote, setNewHistoryNote] = useState("");
  const [newHistoryProj, setNewHistoryProj] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Manual Form State (7 fields)
  const [compCategory, setCompCategory] = useState("Sponsor");
  const [compName, setCompName] = useState("");
  const [socialUrl, setSocialUrl] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [picName, setPicName] = useState("");
  const [isSavingManual, setIsSavingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  // Excel Staging Import State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stagingRows, setStagingRows] = useState<CompanyImportStagingRow[]>([]);
  const [isParsingExcel, setIsParsingExcel] = useState(false);
  const [isImportingRows, setIsImportingRows] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Dynamic Category Filter & Autocomplete List from actual rows
  const dynamicCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of store.companies || []) {
      const trimmed = (c.category || "").trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!map.has(key)) map.set(key, trimmed);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [store.companies]);

  const companies = useMemo(() => {
    return (store.companies || []).filter((c) => {
      if (
        categoryFilter !== "all" &&
        (c.category || "").trim().toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matches =
          c.name.toLowerCase().includes(q) ||
          (c.category || "").toLowerCase().includes(q) ||
          (c.email || "").toLowerCase().includes(q) ||
          (c.address || "").toLowerCase().includes(q) ||
          (c.pic_private_name || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [store.companies, categoryFilter, searchTerm]);

  const existingDbNamesNorm = useMemo(
    () =>
      new Set(
        (store.companies || []).map((c) => normalizeNameClient(c.name)),
      ),
    [store.companies],
  );

  const revalidateStagingClient = (rows: CompanyImportStagingRow[]) => {
    const seen = new Map<string, number>();
    return rows.map((row) => {
      const cleanName = row.name.trim().replace(/\s+/g, " ");
      const norm = normalizeNameClient(cleanName);
      if (cleanName.length < 2) {
        return {
          ...row,
          issue: { reason: "invalid_name", message: "Nama perusahaan minimal 2 karakter." },
        };
      }
      if ((row.category || "").trim().length < 2) {
        return {
          ...row,
          issue: { reason: "missing_category", message: "Kategori wajib diisi." },
        };
      }
      const dupRow = seen.get(norm);
      if (dupRow !== undefined) {
        return {
          ...row,
          issue: {
            reason: "in_batch_duplicate",
            message: `Duplikat dengan baris #${dupRow}.`,
          },
        };
      }
      seen.set(norm, row.rowNumber);
      if (existingDbNamesNorm.has(norm)) {
        return {
          ...row,
          issue: {
            reason: "already_in_database",
            message: "Nama perusahaan sudah ada di Database Sponsor.",
          },
        };
      }
      return { ...row, issue: undefined };
    });
  };

  const resetManualForm = () => {
    setEditingCompany(null);
    setCompCategory("Sponsor");
    setCompName("");
    setSocialUrl("");
    setEmail("");
    setWhatsapp("");
    setAddress("");
    setPicName("");
    setManualError(null);
  };

  const openEditCompanyModal = (comp: CompanyPartner) => {
    setEditingCompany(comp);
    setCompCategory(comp.category || "Sponsor");
    setCompName(comp.name);
    setSocialUrl(comp.social_media_url || "");
    setEmail(comp.email || "");
    setWhatsapp(comp.whatsapp_number || "");
    setAddress(comp.address || "");
    setPicName(comp.pic_private_name || "");
    setManualError(null);
    setAddModalOpen(true);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);
    if (!compName.trim() || !compCategory.trim()) {
      setManualError("Kategori dan Nama Perusahaan wajib diisi.");
      return;
    }

    setIsSavingManual(true);
    try {
      const payload = {
        category: compCategory.trim(),
        name: compName.trim(),
        social_media_url: socialUrl.trim(),
        email: email.trim(),
        whatsapp_number: whatsapp.trim() || null,
        address: address.trim(),
        pic_private_name: picName.trim() || null,
      };

      if (editingCompany) {
        const res = await apiFetch<{ company: Record<string, unknown> }>(
          `/api/v1/companies/${encodeURIComponent(editingCompany.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: payload,
          },
        );
        const normalized = normalizeCompanyFromApi(
          res.company,
          store.companies.find((c) => c.id === editingCompany.id),
        );
        patchPayload((prev) => ({
          ...prev,
          companies: upsertEntityInSlice(prev.companies, normalized),
        }));
        setFeedback(`Data perusahaan "${normalized.name}" berhasil diperbarui.`);
      } else {
        const res = await apiFetch<{ company: Record<string, unknown> }>(
          "/api/v1/companies",
          {
            method: "POST",
            skipGlobalMutationEvent: true,
            body: payload,
          },
        );
        const normalized = normalizeCompanyFromApi(res.company);
        patchPayload((prev) => ({
          ...prev,
          companies: upsertEntityInSlice(prev.companies, normalized, "prepend"),
        }));
        setFeedback(
          `Perusahaan "${normalized.name}" berhasil ditambahkan ke Database Sponsor.`,
        );
      }
      resetManualForm();
      setAddModalOpen(false);
    } catch (err) {
      setManualError(
        err instanceof Error ? err.message : "Gagal menyimpan data sponsor.",
      );
    } finally {
      setIsSavingManual(false);
    }
  };

  const handleExcelFilePicked = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setIsParsingExcel(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/companies/parse-excel", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: {
          rows: Array<{
            rowNumber: number;
            category: string;
            name: string;
            social_media_url: string;
            email: string;
            whatsapp_number: string;
            address: string;
            pic_private_name: string;
          }>;
          validation: {
            issues: Array<{
              index: number;
              reason: string;
              message: string;
            }>;
          };
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || "Gagal membaca file Excel.");
      }

      const issueByIdx = new Map(
        json.data.validation.issues.map((iss) => [iss.index, iss]),
      );
      const mapped: CompanyImportStagingRow[] = json.data.rows.map((r, idx) => ({
        id: `imp-${idx}-${r.rowNumber}`,
        ...r,
        issue: issueByIdx.get(idx)
          ? {
              reason: issueByIdx.get(idx)!.reason,
              message: issueByIdx.get(idx)!.message,
            }
          : undefined,
      }));
      setStagingRows(mapped);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Gagal memproses file Excel.",
      );
    } finally {
      setIsParsingExcel(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCommitCleanExcelRows = async () => {
    const rechecked = revalidateStagingClient(stagingRows);
    setStagingRows(rechecked);
    const validRows = rechecked.filter((r) => !r.issue);
    if (validRows.length === 0) {
      setImportError(
        "Tidak ada baris valid untuk disimpan. Hapus atau perbaiki baris yang duplikat/error terlebih dahulu.",
      );
      return;
    }

    setIsImportingRows(true);
    setImportError(null);
    try {
      const res = await apiFetch<{
        saved: boolean;
        companies: Array<Record<string, unknown>>;
      }>("/api/v1/companies", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          entries: validRows.map((r) => ({
            category: r.category,
            name: r.name,
            social_media_url: r.social_media_url,
            email: r.email,
            whatsapp_number: r.whatsapp_number || null,
            address: r.address,
            pic_private_name: r.pic_private_name || null,
          })),
        },
      });
      if (Array.isArray(res.companies) && res.companies.length > 0) {
        patchPayload((prev) => {
          let nextCompanies = [...prev.companies];
          for (const rawComp of res.companies) {
            nextCompanies = upsertEntityInSlice(
              nextCompanies,
              normalizeCompanyFromApi(rawComp),
              "prepend",
            );
          }
          return { ...prev, companies: nextCompanies };
        });
      }
      setFeedback(
        `${res.companies?.length || validRows.length} data sponsor berhasil diimpor dari Excel.`,
      );
      setStagingRows([]);
      setImportModalOpen(false);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Gagal menyimpan import Excel.",
      );
    } finally {
      setIsImportingRows(false);
    }
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany || !newHistoryNote.trim()) return;
    try {
      const res = await apiFetch<{
        history: {
          created_at?: string;
          notes: string;
          project_name_snapshot?: string | null;
        };
      }>(`/api/v1/companies/${encodeURIComponent(selectedCompany.id)}/histories`, {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          project_name_snapshot: newHistoryProj.trim() || null,
          notes: newHistoryNote.trim(),
        },
      });
      const nextNote = {
        date: (res.history?.created_at || new Date().toISOString()).slice(0, 10),
        notes: res.history?.notes || newHistoryNote.trim(),
        project_name:
          res.history?.project_name_snapshot || newHistoryProj.trim() || undefined,
      };
      patchPayload((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c.id === selectedCompany.id
            ? { ...c, history_notes: [nextNote, ...(c.history_notes ?? [])] }
            : c,
        ),
      }));
      setSelectedCompany((prev) =>
        prev
          ? { ...prev, history_notes: [nextNote, ...(prev.history_notes ?? [])] }
          : null,
      );
      setNewHistoryNote("");
      setNewHistoryProj("");
      setFeedback("Catatan riwayat kerja sama berhasil ditambahkan.");
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Gagal menambahkan catatan.",
      );
    }
  };

  const stagingIssueCount = stagingRows.filter((r) => Boolean(r.issue)).length;
  const stagingCleanCount = stagingRows.length - stagingIssueCount;

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Input Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Referensi Lintas Unit &amp; Proker
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Database Sponsor &amp; Mitra
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Database sponsor dan mitra kolaborasi lengkap dengan kategori bebas, kontak, alamat, link sosial media, import Excel beserta deteksi duplikat nama perusahaan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto shrink-0">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => {
                  resetManualForm();
                  setAddModalOpen(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Manual</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setImportModalOpen(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Input via Excel</span>
              </button>

              <a
                href="/api/v1/companies/template"
                className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-brand-burgundy" />
                <span>Download Template Excel</span>
              </a>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Role Clarity Banner */}
      <div className="p-3.5 rounded-2xl bg-white/90 border border-[#E9E1DC] flex items-start gap-2.5 text-xs text-neutral-dark">
        <Info className="w-4 h-4 text-brand-burgundy shrink-0 mt-0.5" />
        <span>
          {canManage
            ? "Anda memiliki hak kelola penuh (Tambah Manual, Import Excel, Edit, Catat Riwayat & melihat Nama PIC)."
            : "Mode Referensi Pengurus & Proker — Anda dapat mencari perusahaan, memfilter berdasarkan kategori yang tersedia, dan melihat detail kontaknya."}
        </span>
      </div>

      {/* Filter Bar (Dynamic Categories populated from table content) */}
      <div className="p-4 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama perusahaan, kategori, email, alamat, atau PIC..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 min-w-[200px]"
        >
          <option value="all">Semua Kategori ({store.companies.length})</option>
          {dynamicCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* 7-Column Sponsor Table */}
      <div className="rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm overflow-hidden">
        {companies.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-dark">
            Belum ada data sponsor atau mitra yang sesuai dengan pencarian/filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1040px]">
              <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC]">
                <tr className="text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                  <th className="py-3.5 px-4 font-semibold">Kategori</th>
                  <th className="py-3.5 px-4 font-semibold">Nama Perusahaan</th>
                  <th className="py-3.5 px-4 font-semibold">Link Sosial Media</th>
                  <th className="py-3.5 px-4 font-semibold">Email</th>
                  <th className="py-3.5 px-4 font-semibold">Nomor WA</th>
                  <th className="py-3.5 px-4 font-semibold">Alamat</th>
                  <th className="py-3.5 px-4 font-semibold">Nama PIC</th>
                  <th className="py-3.5 px-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                {companies.map((comp) => {
                  const socialHref = comp.social_media_url?.trim() || "";
                  return (
                    <tr
                      key={comp.id}
                      onClick={() => setSelectedCompany(comp)}
                      className="hover:bg-[#FCF8F6]/70 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded-full bg-brand-burgundy/10 text-brand-burgundy border border-brand-burgundy/20">
                          {comp.category || "Sponsor"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 max-w-[220px]">
                        <p className="font-serif font-bold text-sm text-wine-950 truncate">
                          {comp.name}
                        </p>
                        <span className="text-[10px] text-neutral-light">
                          {comp.history_notes.length} riwayat kerja sama
                        </span>
                      </td>

                      <td className="py-3.5 px-4 max-w-[180px]">
                        {socialHref ? (
                          <a
                            href={
                              socialHref.startsWith("http")
                                ? socialHref
                                : `https://${socialHref}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-brand-burgundy hover:underline font-medium truncate max-w-full"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{socialHref}</span>
                          </a>
                        ) : (
                          <span className="text-neutral-light">-</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 max-w-[190px]">
                        <span className="inline-flex items-center gap-1.5 text-wine-950 truncate max-w-full">
                          <Mail className="w-3 h-3 text-[#AF7D66] shrink-0" />
                          <span className="truncate">
                            {comp.email || comp.official_contact || "-"}
                          </span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-wine-950">
                        {comp.whatsapp_number ? (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-emerald-700" />
                            {comp.whatsapp_number}
                          </span>
                        ) : (
                          <span className="text-neutral-light">-</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 max-w-[210px]">
                        <span className="inline-flex items-start gap-1 text-neutral-dark line-clamp-2">
                          <MapPin className="w-3 h-3 text-brand-burgundy shrink-0 mt-0.5" />
                          <span>{comp.address || "-"}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {canSeePic ? (
                          comp.pic_private_name ? (
                            <span className="font-medium text-wine-950 inline-flex items-center gap-1">
                              <User className="w-3 h-3 text-brand-burgundy" />
                              {comp.pic_private_name}
                            </span>
                          ) : (
                            <span className="text-neutral-light">-</span>
                          )
                        ) : (
                          <span className="text-[10px] text-neutral-light inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Terbatas
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canManage && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditCompanyModal(comp);
                              }}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCompany(comp);
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 font-semibold text-brand-burgundy inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Detail</span>
                            <Handshake className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: Tambah / Edit Manual Sponsor (7 Fields + Free Category with Datalist) */}
      <EditorialModal
        isOpen={addModalOpen}
        onClose={() => {
          resetManualForm();
          setAddModalOpen(false);
        }}
        badge={editingCompany ? "Edit Perusahaan" : "Input Manual Sponsor"}
        title={
          editingCompany
            ? `Edit: ${editingCompany.name}`
            : "Tambah Perusahaan Sponsor / Mitra"
        }
        subtitle="Kategori dapat diisi bebas sesuai sektor perusahaan; otomatis masuk ke filter tabel."
        maxWidth="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                resetManualForm();
                setAddModalOpen(false);
              }}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingManual}
              form="manual-company-form"
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {isSavingManual ? "Menyimpan..." : "Simpan Data"}
            </button>
          </>
        }
      >
        <form id="manual-company-form" onSubmit={handleSaveManual} className="space-y-3.5 text-xs">
          {manualError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
              {manualError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Kategori (Bebas) *</label>
              <input
                type="text"
                required
                list="sponsor-category-suggestions"
                value={compCategory}
                onChange={(e) => setCompCategory(e.target.value)}
                placeholder="Contoh: F&B, Perbankan, Teknologi..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
              <datalist id="sponsor-category-suggestions">
                {dynamicCategories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Nama Perusahaan *</label>
              <input
                type="text"
                required
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder="Contoh: PT Bank Mandiri (Persero) Tbk"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Link Sosial Media</label>
              <input
                type="text"
                value={socialUrl}
                onChange={(e) => setSocialUrl(e.target.value)}
                placeholder="https://instagram.com/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="csr@perusahaan.co.id"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Nomor WA (Opsional)</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="081234567890"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] font-mono text-sm text-wine-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Nama PIC (Opsional)</label>
              <input
                type="text"
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                placeholder="Nama contact person (opsional)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">Alamat Perusahaan</label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Alamat lengkap kantor atau cabang terkait..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
              />
            </div>
          </div>
        </form>
      </EditorialModal>

      {/* MODAL 2: Import Excel + Duplicate Detection by Nama Perusahaan */}
      <EditorialModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        badge="Import Batch Sponsor"
        title="Input Data Sponsor via Excel"
        subtitle="Unggah file Excel (.xlsx / .csv) sesuai template. Sistem otomatis mengecek duplikat berdasarkan Nama Perusahaan."
        maxWidth="xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <a
              href="/api/v1/companies/template"
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-brand-burgundy inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template Excel</span>
            </a>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
              >
                Tutup
              </button>
              {stagingRows.length > 0 && (
                <button
                  type="button"
                  disabled={isImportingRows || stagingCleanCount === 0}
                  onClick={() => void handleCommitCleanExcelRows()}
                  className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {isImportingRows
                    ? "Mengimpor..."
                    : `Simpan ${stagingCleanCount} Data Valid`}
                </button>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {importError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-[#FCF8F6] border border-dashed border-[#D8C7BC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <strong className="text-wine-950 block">Pilih File Excel (.xlsx / .csv)</strong>
              <span className="text-[11px] text-neutral-dark">
                Urutan kolom: Kategori, Nama Perusahaan, Link Sosial Media, Email, Nomor WA, Alamat, Nama PIC.
              </span>
            </div>
            <label className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>{isParsingExcel ? "Membaca..." : "Pilih File"}</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv,.txt"
                onChange={handleExcelFilePicked}
                className="hidden"
              />
            </label>
          </div>

          {stagingRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-wine-950">
                  Pratinjau Import ({stagingRows.length} baris):{" "}
                  <span className="text-emerald-700">{stagingCleanCount} valid</span>
                  {stagingIssueCount > 0 && (
                    <span className="text-rose-700">
                      {" "}• {stagingIssueCount} duplikat/perlu diperbaiki
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setStagingRows([])}
                  className="text-[11px] text-neutral-dark hover:underline cursor-pointer"
                >
                  Bersihkan Pratinjau
                </button>
              </div>

              <div className="overflow-x-auto max-h-72 rounded-2xl border border-[#E9E1DC]">
                <table className="w-full text-left border-collapse min-w-[780px] text-[11px]">
                  <thead className="bg-[#FCF8F6] border-b border-[#E9E1DC] sticky top-0">
                    <tr className="font-mono uppercase text-neutral-dark">
                      <th className="py-2 px-3">Kategori</th>
                      <th className="py-2 px-3">Nama Perusahaan</th>
                      <th className="py-2 px-3">Email</th>
                      <th className="py-2 px-3">Status Pengecekan</th>
                      <th className="py-2 px-3 text-right">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E1DC]/70 bg-white">
                    {stagingRows.map((row) => (
                      <tr
                        key={row.id}
                        className={row.issue ? "bg-rose-50/70" : ""}
                      >
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={row.category}
                            onChange={(e) =>
                              setStagingRows((prev) =>
                                revalidateStagingClient(
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, category: e.target.value }
                                      : r,
                                  ),
                                ),
                              )
                            }
                            className="w-28 px-2 py-1 rounded border border-[#E9E1DC]"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              setStagingRows((prev) =>
                                revalidateStagingClient(
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, name: e.target.value }
                                      : r,
                                  ),
                                ),
                              )
                            }
                            className="w-48 px-2 py-1 rounded border border-[#E9E1DC] font-semibold"
                          />
                        </td>
                        <td className="py-2 px-3 text-neutral-dark">
                          {row.email || "-"}
                        </td>
                        <td className="py-2 px-3">
                          {row.issue ? (
                            <span className="text-rose-700 font-semibold">
                              {row.issue.message}
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">
                              Siap Simpan
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setStagingRows((prev) =>
                                revalidateStagingClient(
                                  prev.filter((r) => r.id !== row.id),
                                ),
                              )
                            }
                            className="p-1 text-rose-600 hover:bg-rose-100 rounded cursor-pointer"
                            aria-label={`Hapus baris ${row.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </EditorialModal>

      {/* MODAL 3: Detail Perusahaan & Riwayat Kerja Sama */}
      <EditorialModal
        isOpen={!!selectedCompany}
        onClose={() => setSelectedCompany(null)}
        badge={selectedCompany?.category || "Perusahaan"}
        title={selectedCompany?.name || "Detail Perusahaan"}
        subtitle={selectedCompany?.address || "Detail & riwayat kerja sama perusahaan"}
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-between w-full">
            {canManage && selectedCompany ? (
              <button
                type="button"
                onClick={() => {
                  const target = selectedCompany;
                  setSelectedCompany(null);
                  openEditCompanyModal(target);
                }}
                className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
              >
                Edit Data Perusahaan
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setSelectedCompany(null)}
              className="px-5 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
            >
              Tutup
            </button>
          </div>
        }
      >
        {selectedCompany && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <span className="text-[10px] font-mono uppercase text-neutral-light block">
                  Email &amp; WhatsApp
                </span>
                <strong className="text-wine-950 block">
                  {selectedCompany.email || selectedCompany.official_contact || "-"}
                </strong>
                {selectedCompany.whatsapp_number && (
                  <span className="font-mono text-emerald-700 block mt-0.5">
                    WA: {selectedCompany.whatsapp_number}
                  </span>
                )}
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <span className="text-[10px] font-mono uppercase text-neutral-light flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Nama PIC
                </span>
                {canSeePic ? (
                  <strong className="text-wine-950 block mt-0.5">
                    {selectedCompany.pic_private_name || "-"}
                  </strong>
                ) : (
                  <span className="text-[11px] text-neutral-dark block mt-0.5">
                    Terbatas khusus Partnership &amp; Pimpinan.
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <strong className="text-wine-950 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-brand-burgundy" />
                <span>Riwayat Kerja Sama ({selectedCompany.history_notes.length})</span>
              </strong>
              <div className="space-y-2">
                {selectedCompany.history_notes.map((h, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono text-neutral-light">
                      <span>{h.date}</span>
                      {h.project_name && (
                        <span className="text-brand-burgundy font-bold">
                          {h.project_name}
                        </span>
                      )}
                    </div>
                    <p className="text-wine-950 leading-relaxed">{h.notes}</p>
                  </div>
                ))}
              </div>
            </div>

            {canManage && (
              <form
                onSubmit={handleAddInteraction}
                className="space-y-2.5 pt-3 border-t border-[#E9E1DC]"
              >
                <strong className="text-wine-950 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#AF7D66]" />
                  <span>Tambah Catatan Riwayat Kerja Sama</span>
                </strong>
                <input
                  type="text"
                  value={newHistoryProj}
                  onChange={(e) => setNewHistoryProj(e.target.value)}
                  placeholder="Nama Proker / Event terkait (opsional)"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={newHistoryNote}
                    onChange={(e) => setNewHistoryNote(e.target.value)}
                    placeholder="Contoh: Sponsorship dana Rp 5 Jt & booth di Business Expo..."
                    className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-brand-burgundy text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Catat
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </EditorialModal>
    </div>
  );
}
