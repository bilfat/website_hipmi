"use client";

import { useMemo, useState } from "react";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeMedpartPackageFromApi,
  normalizeMedpartSubmissionFromApi,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { MedpartPackageConfig, MedpartSubmission } from "@/types/domain";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck,
  ListChecks,
  Lock,
  Plus,
  QrCode,
  Search,
  Send,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";

type MainTab = "packages" | "queue";

function formatRupiah(amount: number) {
  return `Rp ${Number(amount || 0).toLocaleString("id-ID")}`;
}

function getScheduleBadge(dateStr: string) {
  if (!dateStr) return { label: "-", cls: "bg-stone-100 text-stone-700 border-stone-200" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return { label: dateStr, cls: "bg-stone-100 text-stone-700 border-stone-200" };
  }
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      label: `Terlewat H+${Math.abs(diffDays)}`,
      cls: "bg-rose-50 text-rose-700 border-rose-200",
    };
  }
  if (diffDays === 0) {
    return { label: "Hari Ini (H-0)", cls: "bg-amber-50 text-amber-800 border-amber-300" };
  }
  if (diffDays <= 3) {
    return { label: `H-${diffDays} (Segera)`, cls: "bg-amber-50 text-amber-800 border-amber-200" };
  }
  return { label: `H-${diffDays}`, cls: "bg-emerald-50 text-emerald-800 border-emerald-200" };
}

function isGate1Approved(sub: MedpartSubmission) {
  return sub.package_type === "Berbayar"
    ? sub.payment_status === "approved"
    : sub.requirement_status === "approved";
}

function isGate1Rejected(sub: MedpartSubmission) {
  return sub.package_type === "Berbayar"
    ? sub.payment_status === "rejected"
    : sub.requirement_status === "rejected";
}

function getGateBadge(sub: MedpartSubmission) {
  if (sub.status === "published") {
    return { label: "Selesai (Done)", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  }
  if (sub.status === "approved") {
    return { label: "ACC • Antrian Tayang", cls: "bg-sky-50 text-sky-800 border-sky-200" };
  }
  if (isGate1Rejected(sub)) {
    return {
      label: sub.package_type === "Berbayar" ? "Bayar Ditolak" : "Syarat Ditolak",
      cls: "bg-rose-50 text-rose-800 border-rose-200",
    };
  }
  if (sub.document_status === "revision_needed" || sub.status === "revision_needed") {
    return { label: "Perlu Revisi Dokumen", cls: "bg-amber-50 text-amber-900 border-amber-200" };
  }
  if (sub.document_status === "rejected" || sub.status === "rejected") {
    return { label: "Dokumen Ditolak", cls: "bg-rose-50 text-rose-800 border-rose-200" };
  }
  if (isGate1Approved(sub)) {
    return {
      label: sub.package_type === "Berbayar" ? "Bayar ACC → Cek Dokumen" : "Syarat ACC → Cek Dokumen",
      cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
    };
  }
  return {
    label: sub.package_type === "Berbayar" ? "Menunggu ACC Bayar" : "Menunggu ACC Syarat",
    cls: "bg-stone-100 text-stone-700 border-stone-200",
  };
}

export default function MedpartManagementPage() {
  const { store, data, permissions, patchPayload } = useAppData();

  const canReview = Boolean(
    permissions?.canReviewMedpart ||
      permissions?.canPublishMedpart ||
      permissions?.isSystemAdmin,
  );
  const canManagePackages = canReview;

  const packages: MedpartPackageConfig[] = useMemo(
    () => (store.medpart_packages || []) as MedpartPackageConfig[],
    [store.medpart_packages],
  );
  const allSubmissions: MedpartSubmission[] = useMemo(
    () => (store.medpart_submissions || []) as MedpartSubmission[],
    [store.medpart_submissions],
  );

  // Navigation: overview ("packages" / "queue") OR inside a specific package
  const [mainTab, setMainTab] = useState<MainTab>("packages");
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [subFilterStatus, setSubFilterStatus] = useState<
    "all" | "review" | "ready" | "rejected_or_rev" | "done"
  >("all");
  const [subSearch, setSubSearch] = useState("");
  const [queuePackageFilter, setQueuePackageFilter] = useState("all");
  const [showDoneInQueue, setShowDoneInQueue] = useState(false);

  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Package Modal (Create / Edit)
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState("");
  const [pkgType, setPkgType] = useState<"Gratis" | "Berbayar">("Berbayar");
  const [pkgPrice, setPkgPrice] = useState("50000");
  const [pkgDescription, setPkgDescription] = useState("");
  const [pkgBenefits, setPkgBenefits] = useState<string[]>([""]);
  const [pkgRequirements, setPkgRequirements] = useState<string[]>([""]);
  const [pkgQrisKey, setPkgQrisKey] = useState("");
  const [pkgQrisUrl, setPkgQrisUrl] = useState("");
  const [pkgQrisNote, setPkgQrisNote] = useState("");
  const [pkgActive, setPkgActive] = useState(true);
  const [pkgSaving, setPkgSaving] = useState(false);

  // Review Modal
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState("");
  const [revisionReasonInput, setRevisionReasonInput] = useState("");
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const selectedPkg = useMemo(
    () => packages.find((p) => p.id === selectedPkgId) || null,
    [packages, selectedPkgId],
  );

  const liveSelected = useMemo(
    () => allSubmissions.find((s) => s.id === selectedSubId) || null,
    [allSubmissions, selectedSubId],
  );

  const matchSubmissionToPackage = (sub: MedpartSubmission, pkg: MedpartPackageConfig) =>
    sub.package_id === pkg.id || (!sub.package_id && sub.package_name === pkg.name);

  // Queue submissions (Gate 1 ACC + Gate 2 ACC), sorted closest event date first
  const queueSubmissions = useMemo(() => {
    return allSubmissions
      .filter((m) => {
        if (showDoneInQueue) {
          if (m.status !== "approved" && m.status !== "published") return false;
        } else {
          if (m.status !== "approved") return false;
        }
        if (queuePackageFilter !== "all") {
          const pkg = packages.find((p) => p.id === queuePackageFilter);
          if (pkg && !matchSubmissionToPackage(m, pkg)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Pending queue first, done items at bottom
        if (a.status !== b.status) return a.status === "approved" ? -1 : 1;
        return (a.requested_publish_date || "9999-12-31").localeCompare(
          b.requested_publish_date || "9999-12-31",
        );
      });
  }, [allSubmissions, packages, queuePackageFilter, showDoneInQueue]);

  const readyQueueCount = useMemo(
    () => allSubmissions.filter((m) => m.status === "approved").length,
    [allSubmissions],
  );

  // Package-scoped submissions & financial stats
  const pkgSubmissions = useMemo(() => {
    if (!selectedPkg) return [];
    return allSubmissions.filter((m) => matchSubmissionToPackage(m, selectedPkg));
  }, [allSubmissions, selectedPkg]);

  const pkgStats = useMemo(() => {
    const total = pkgSubmissions.length;
    const ready = pkgSubmissions.filter((s) => s.status === "approved").length;
    const done = pkgSubmissions.filter((s) => s.status === "published").length;
    const review = pkgSubmissions.filter(
      (s) => s.status !== "approved" && s.status !== "published" && !isGate1Rejected(s) && s.document_status !== "rejected",
    ).length;
    const approvedPaidSubs = pkgSubmissions.filter(
      (s) => s.package_type === "Berbayar" && s.payment_status === "approved",
    );
    const totalRevenue = approvedPaidSubs.reduce((sum, s) => sum + Number(s.amount || 0), 0);
    return {
      total,
      review,
      ready,
      done,
      totalRevenue,
      approvedPaidCount: approvedPaidSubs.length,
    };
  }, [pkgSubmissions]);

  const filteredPkgSubmissions = useMemo(() => {
    return pkgSubmissions.filter((m) => {
      if (subFilterStatus === "review") {
        if (
          m.status === "approved" ||
          m.status === "published" ||
          isGate1Rejected(m) ||
          m.document_status === "rejected" ||
          m.document_status === "revision_needed"
        ) {
          return false;
        }
      } else if (subFilterStatus === "ready") {
        if (m.status !== "approved") return false;
      } else if (subFilterStatus === "done") {
        if (m.status !== "published") return false;
      } else if (subFilterStatus === "rejected_or_rev") {
        if (!isGate1Rejected(m) && m.document_status !== "rejected" && m.document_status !== "revision_needed") {
          return false;
        }
      }

      if (subSearch.trim()) {
        const q = subSearch.trim().toLowerCase();
        return (
          m.tracking_code.toLowerCase().includes(q) ||
          m.event_name.toLowerCase().includes(q) ||
          m.applicant_name.toLowerCase().includes(q) ||
          m.organization.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [pkgSubmissions, subFilterStatus, subSearch]);

  const openCreatePackageModal = () => {
    setEditingPkgId(null);
    setPkgName("");
    setPkgType("Berbayar");
    setPkgPrice("50000");
    setPkgDescription("");
    setPkgBenefits(["Feed Instagram & IG Story", "Pin/Repost Event"]);
    setPkgRequirements(["Follow Instagram @hipmi.telkom", "Repost Poster di IG Story"]);
    setPkgQrisKey("");
    setPkgQrisUrl("");
    setPkgQrisNote("");
    setPkgActive(true);
    setPkgModalOpen(true);
  };

  const openEditPackageModal = (pkg: MedpartPackageConfig) => {
    const rawPkg = data.medpartPackages.find((p) => p.id === pkg.id);
    setEditingPkgId(pkg.id);
    setPkgName(pkg.name);
    setPkgType(pkg.type);
    setPkgPrice(String(pkg.price || 0));
    setPkgDescription(pkg.description || "");
    setPkgBenefits(pkg.benefits.length > 0 ? [...pkg.benefits] : [""]);
    const reqList =
      pkg.requirement_items && pkg.requirement_items.length > 0
        ? pkg.requirement_items
        : pkg.requirements
          ? pkg.requirements.split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean)
          : [""];
    setPkgRequirements(reqList.length > 0 ? reqList : [""]);
    setPkgQrisKey(rawPkg?.qris_image_key || "");
    setPkgQrisUrl(pkg.qris_image_url || "");
    setPkgQrisNote(pkg.qris_note || "");
    setPkgActive(pkg.active !== false);
    setPkgModalOpen(true);
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePackages || !pkgName.trim()) return;

    const cleanBenefits = pkgBenefits.map((b) => b.trim()).filter(Boolean);
    const cleanReqs =
      pkgType === "Gratis" ? pkgRequirements.map((r) => r.trim()).filter(Boolean) : [];

    setPkgSaving(true);
    try {
      const payload = {
        ...(editingPkgId ? { id: editingPkgId } : {}),
        name: pkgName.trim(),
        type: pkgType,
        price: pkgType === "Gratis" ? 0 : Math.max(0, Number(pkgPrice) || 0),
        description: pkgDescription.trim(),
        benefits: cleanBenefits,
        requirement_items: cleanReqs,
        requirements: cleanReqs.join("\n"),
        qris_image_key: pkgType === "Berbayar" ? (pkgQrisKey || null) : null,
        qris_note: pkgType === "Berbayar" ? (pkgQrisNote.trim() || null) : null,
        is_active: pkgActive,
      };

      const res = await apiFetch<{ package: Record<string, unknown> }>("/api/v1/medpart/packages", {
        method: editingPkgId ? "PATCH" : "POST",
        skipGlobalMutationEvent: true,
        body: payload,
      });

      patchPayload(
        (prev) => ({
          ...prev,
          medpartPackages: upsertEntityInSlice(
            prev.medpartPackages,
            normalizeMedpartPackageFromApi(
              res.package,
              editingPkgId
                ? prev.medpartPackages.find((p) => p.id === editingPkgId)
                : undefined,
            ),
          ),
        }),
        { touchesPublicSlice: true },
      );

      setPkgModalOpen(false);
      setFeedback({
        type: "ok",
        text: `Paket "${pkgName.trim()}" berhasil ${editingPkgId ? "diperbarui" : "ditambahkan"}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan paket media partner.",
      });
    } finally {
      setPkgSaving(false);
    }
  };

  const handleTogglePackageActive = async (pkg: MedpartPackageConfig) => {
    if (!canManagePackages) return;
    try {
      const rawPkg = data.medpartPackages.find((p) => p.id === pkg.id);
      const res = await apiFetch<{ package: Record<string, unknown> }>("/api/v1/medpart/packages", {
        method: "PATCH",
        skipGlobalMutationEvent: true,
        body: {
          id: pkg.id,
          name: pkg.name,
          type: pkg.type,
          price: pkg.price,
          description: pkg.description || "",
          benefits: pkg.benefits || [],
          requirement_items: pkg.requirement_items || [],
          requirements: pkg.requirements || "",
          qris_image_key: rawPkg?.qris_image_key ?? null,
          qris_note: pkg.qris_note ?? null,
          is_active: !(pkg.active !== false),
        },
      });
      patchPayload(
        (prev) => ({
          ...prev,
          medpartPackages: upsertEntityInSlice(
            prev.medpartPackages,
            normalizeMedpartPackageFromApi(res.package, rawPkg),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setFeedback({
        type: "ok",
        text: `Paket "${pkg.name}" kini ${pkg.active !== false ? "dinonaktifkan" : "ditayangkan"}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengubah status paket.",
      });
    }
  };

  const handleDeletePackage = async (pkg: MedpartPackageConfig) => {
    if (!canManagePackages) return;
    try {
      await apiFetch(`/api/v1/medpart/packages?id=${encodeURIComponent(pkg.id)}`, {
        method: "DELETE",
        skipGlobalMutationEvent: true,
      });
      patchPayload(
        (prev) => ({
          ...prev,
          medpartPackages: removeEntityFromSlice(prev.medpartPackages, pkg.id),
        }),
        { touchesPublicSlice: true },
      );
      if (selectedPkgId === pkg.id) setSelectedPkgId(null);
      setFeedback({ type: "ok", text: `Paket "${pkg.name}" dihapus.` });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal menghapus paket.",
      });
    }
  };

  const openReviewModal = (sub: MedpartSubmission) => {
    setSelectedSubId(sub.id);
    setRejectReasonInput("");
    setRevisionReasonInput("");
    setProofPreviewUrl(null);
  };

  const handleLoadProofPreview = async (proofKey: string) => {
    setProofLoading(true);
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(proofKey)}`,
      );
      setProofPreviewUrl(res.downloadUrl);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal membuka preview bukti pembayaran.",
      });
    } finally {
      setProofLoading(false);
    }
  };

  const handleSubmissionAction = async (
    submissionId: string,
    action:
      | "approve_payment"
      | "reject_payment"
      | "approve_requirement"
      | "reject_requirement"
      | "approve_document"
      | "request_document_revision"
      | "reject_document"
      | "mark_published"
      | "requeue_published",
    reason?: string,
  ) => {
    setActionBusy(true);
    try {
      const res = await apiFetch<{ submission: Record<string, unknown> }>(
        `/api/v1/medpart/submissions/${encodeURIComponent(submissionId)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            action,
            ...(reason ? { reason } : {}),
          },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        medpartSubmissions: upsertEntityInSlice(
          prev.medpartSubmissions,
          normalizeMedpartSubmissionFromApi(
            res.submission,
            prev.medpartSubmissions.find((m) => m.id === submissionId),
          ),
        ),
      }));

      setRejectReasonInput("");
      setRevisionReasonInput("");

      const msgMap: Record<string, string> = {
        approve_payment: "Pembayaran di-ACC! Sekarang lanjutkan review dokumen.",
        reject_payment: "Pembayaran ditolak beserta alasan. Pengaju dapat upload ulang bukti.",
        approve_requirement: "Persyaratan di-ACC! Sekarang lanjutkan review dokumen.",
        reject_requirement: "Persyaratan ditolak beserta alasan. Pengaju dapat edit link bukti.",
        approve_document: "Dokumen di-ACC! Pengajuan otomatis masuk Antrian Publikasi.",
        request_document_revision: "Permintaan revisi dokumen dikirim ke pengaju.",
        reject_document: "Dokumen ditolak.",
        mark_published: "Publikasi ditandai Selesai (Done)!",
        requeue_published: "Dikembalikan ke Antrian Publikasi.",
      };
      setFeedback({ type: "ok", text: msgMap[action] || "Status pengajuan diperbarui." });

      if (action === "approve_document" || action === "mark_published") {
        setSelectedSubId(null);
      }
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal memproses aksi pengajuan.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Layanan Khusus • Kompartemen Media Partner
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            {selectedPkg ? `Pengaju • ${selectedPkg.name}` : "Manajemen Media Partner"}
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            {selectedPkg
              ? "Verifikasi 2 tahap (Pembayaran/Persyaratan → Dokumen/Materi) sebelum pengajuan masuk ke Antrian Publikasi."
              : "Kelola paket media partner (Gratis & Berbayar), review pengajuan per paket, dan pantau antrian publikasi sesuai jadwal event terdekat."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedPkg ? (
            <button
              type="button"
              onClick={() => {
                setSelectedPkgId(null);
                setSubSearch("");
                setSubFilterStatus("all");
              }}
              className="px-4 py-2.5 rounded-full bg-white border border-[#E2D7D0] hover:bg-[#FCF8F6] text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Daftar Paket
            </button>
          ) : (
            canManagePackages && (
              <button
                type="button"
                onClick={openCreatePackageModal}
                className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Paket Media Partner</span>
              </button>
            )
          )}
        </div>
      </div>

      {!canReview && (
        <div className="p-3.5 rounded-2xl bg-amber-50/85 border border-amber-200/90 text-xs text-amber-950 flex items-center gap-2">
          <Eye className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Mode Pemantauan ({permissions?.orgRoleProfile || "Organisasi"}) — Proses verifikasi &amp; kelola paket dilakukan oleh unit berwenang.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* ===================== OVERVIEW MODE: TABS (DAFTAR PAKET & ANTRIAN PUBLIKASI) ===================== */}
      {!selectedPkg && (
        <>
          <div className="inline-flex p-1.5 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs gap-1.5">
            <button
              type="button"
              onClick={() => setMainTab("packages")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                mainTab === "packages"
                  ? "bg-brand-burgundy text-white shadow-sm"
                  : "text-neutral-dark hover:text-wine-950 hover:bg-[#FCF8F6]"
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Daftar Paket ({packages.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMainTab("queue")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                mainTab === "queue"
                  ? "bg-brand-burgundy text-white shadow-sm"
                  : "text-neutral-dark hover:text-wine-950 hover:bg-[#FCF8F6]"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>Antrian Publikasi</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                  mainTab === "queue"
                    ? "bg-white/20 text-white"
                    : "bg-sky-100 text-sky-800"
                }`}
              >
                {readyQueueCount}
              </span>
            </button>
          </div>

          {/* TAB 1: PACKAGE CARDS */}
          {mainTab === "packages" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {packages.length === 0 ? (
                <div className="md:col-span-3 p-10 rounded-3xl bg-white border border-[#E9E1DC] text-center space-y-2 text-xs text-neutral-dark">
                  <p className="font-serif text-base font-bold text-wine-950">
                    Belum ada paket media partner.
                  </p>
                  <p>Klik &ldquo;Tambah Paket Media Partner&rdquo; di kanan atas untuk membuat paket pertama.</p>
                </div>
              ) : (
                packages.map((pkg) => {
                  const subs = allSubmissions.filter((m) => matchSubmissionToPackage(m, pkg));
                  const reviewCount = subs.filter(
                    (s) =>
                      s.status !== "approved" &&
                      s.status !== "published" &&
                      !isGate1Rejected(s) &&
                      s.document_status !== "rejected",
                  ).length;
                  const accCount = subs.filter((s) => s.status === "approved").length;
                  const doneCount = subs.filter((s) => s.status === "published").length;
                  const approvedPaidSum = subs
                    .filter((s) => s.package_type === "Berbayar" && s.payment_status === "approved")
                    .reduce((acc, s) => acc + Number(s.amount || 0), 0);
                  const isPaid = pkg.type === "Berbayar" || pkg.price > 0;

                  return (
                    <div
                      key={pkg.id}
                      className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm flex flex-col justify-between gap-4 hover:border-brand-burgundy/35 transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                              isPaid
                                ? "bg-gold-100 text-gold-900 border-gold-300"
                                : "bg-emerald-50 text-emerald-800 border-emerald-200"
                            }`}
                          >
                            {pkg.type}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              pkg.active !== false
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-stone-100 text-stone-600 border-stone-200"
                            }`}
                          >
                            {pkg.active !== false ? "Tayang" : "Nonaktif"}
                          </span>
                        </div>

                        <div>
                          <h3 className="font-serif text-lg font-bold text-wine-950">{pkg.name}</h3>
                          <p className="font-mono text-base font-bold text-brand-burgundy mt-0.5">
                            {isPaid ? formatRupiah(pkg.price) : "Gratis"}
                          </p>
                          {pkg.description && (
                            <p className="text-xs text-neutral-dark mt-1.5 line-clamp-2">
                              {pkg.description}
                            </p>
                          )}
                        </div>

                        {/* Stats Mini Grid */}
                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-[#FCF8F6] border border-[#EFE7E2] text-center">
                          <div>
                            <span className="text-[10px] text-neutral-dark block">Pengaju</span>
                            <strong className="font-mono text-sm text-wine-950">{subs.length}</strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-neutral-dark block">Review</span>
                            <strong className="font-mono text-sm text-amber-700">{reviewCount}</strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-neutral-dark block">ACC / Done</span>
                            <strong className="font-mono text-sm text-emerald-700">
                              {accCount}/{doneCount}
                            </strong>
                          </div>
                        </div>

                        {isPaid && (
                          <div className="px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between text-xs">
                            <span className="text-emerald-900 font-medium inline-flex items-center gap-1">
                              <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                              Total Keuangan ACC
                            </span>
                            <strong className="font-mono text-emerald-800">
                              {formatRupiah(approvedPaidSum)}
                            </strong>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 pt-2 border-t border-[#EFE7E2]">
                        <button
                          type="button"
                          onClick={() => setSelectedPkgId(pkg.id)}
                          className="w-full py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat Pengaju ({subs.length})</span>
                        </button>

                        {canManagePackages && (
                          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => openEditPackageModal(pkg)}
                              className="py-1.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] hover:bg-gold-50 text-wine-950 font-semibold inline-flex items-center justify-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleTogglePackageActive(pkg)}
                              className="py-1.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] hover:bg-gold-50 text-wine-950 font-semibold"
                            >
                              {pkg.active !== false ? "Nonaktif" : "Tayangkan"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePackage(pkg)}
                              className="py-1.5 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold inline-flex items-center justify-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Hapus
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: PUBLICATION QUEUE (SORTED CLOSEST EVENT DATE FIRST) */}
          {mainTab === "queue" && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={queuePackageFilter}
                    onChange={(e) => setQueuePackageFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
                  >
                    <option value="all">Semua Paket Media Partner</option>
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showDoneInQueue}
                      onChange={(e) => setShowDoneInQueue(e.target.checked)}
                    />
                    <span className="text-wine-950 font-medium">Tampilkan yang Sudah Done</span>
                  </label>
                </div>
                <span className="text-[11px] text-neutral-dark">
                  Diurutkan otomatis dari <strong>tanggal event terdekat</strong> di paling atas.
                </span>
              </div>

              <div className="rounded-3xl bg-white border border-[#E9E1DC] shadow-sm overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FAF6F3] border-b border-[#E2D7D0] text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                      <th className="py-3.5 px-4">Tanggal Event</th>
                      <th className="py-3.5 px-4">Kegiatan &amp; Paket</th>
                      <th className="py-3.5 px-4">Penanggung Jawab</th>
                      <th className="py-3.5 px-4">Materi</th>
                      <th className="py-3.5 px-4 text-right">Status &amp; Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE7E2] text-xs">
                    {queueSubmissions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-neutral-dark">
                          Belum ada pengajuan ACC yang masuk antrian publikasi.
                        </td>
                      </tr>
                    ) : (
                      queueSubmissions.map((item) => {
                        const sched = getScheduleBadge(item.requested_publish_date);
                        const isDone = item.status === "published";
                        return (
                          <tr key={item.id} className="hover:bg-[#FCF8F6]/70">
                            <td className="py-3.5 px-4 whitespace-nowrap align-top">
                              <div className="font-mono font-bold text-wine-950">
                                {item.requested_publish_date || "-"}
                              </div>
                              {!isDone && (
                                <span
                                  className={`mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${sched.cls}`}
                                >
                                  {sched.label}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <span className="font-mono text-[10px] font-bold text-brand-burgundy block">
                                {item.tracking_code} • {item.package_name} ({item.package_type})
                              </span>
                              <strong className="font-serif text-sm text-wine-950 block">
                                {item.event_name}
                              </strong>
                              {item.event_instagram && (
                                <span className="text-[11px] text-neutral-dark block">
                                  IG: {item.event_instagram}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <strong className="text-wine-950 block">{item.applicant_name}</strong>
                              <span className="text-[11px] text-neutral-dark block">
                                {item.organization}
                              </span>
                              <span className="text-[11px] font-mono text-wine-800 block">
                                {item.contact_phone}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 align-top">
                              <div className="flex flex-col gap-1">
                                {item.poster_url && (
                                  <a
                                    href={item.poster_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3 h-3" /> Poster
                                  </a>
                                )}
                                {item.proposal_link && (
                                  <a
                                    href={item.proposal_link}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3 h-3" /> Proposal/TOR
                                  </a>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openReviewModal(item)}
                                  className="px-3 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E2D7D0] text-wine-950 text-[11px] font-semibold hover:bg-gold-50"
                                >
                                  Detail
                                </button>
                                {canReview &&
                                  (isDone ? (
                                    <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Done
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={actionBusy}
                                      onClick={() =>
                                        void handleSubmissionAction(item.id, "mark_published")
                                      }
                                      className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-2xs"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Sudah Dikerjakan
                                    </button>
                                  ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ===================== PACKAGE DETAIL VIEW: STATS + APPLICANTS ===================== */}
      {selectedPkg && (
        <div className="space-y-5">
          {/* Stats Bar (includes Total Keuangan ACC for Paid packages) */}
          <div
            className={`grid grid-cols-2 ${
              selectedPkg.type === "Berbayar" || selectedPkg.price > 0
                ? "lg:grid-cols-5"
                : "lg:grid-cols-4"
            } gap-3`}
          >
            {(selectedPkg.type === "Berbayar" || selectedPkg.price > 0) && (
              <div className="col-span-2 lg:col-span-1 p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-mono uppercase font-bold text-emerald-800 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5" /> Total Keuangan Paket
                </span>
                <strong className="font-serif text-xl font-bold text-emerald-950 block">
                  {formatRupiah(pkgStats.totalRevenue)}
                </strong>
                <span className="text-[11px] text-emerald-800 block">
                  Dari {pkgStats.approvedPaidCount} pembayaran ACC
                </span>
              </div>
            )}
            <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-neutral-dark block">
                Total Pengaju
              </span>
              <strong className="font-serif text-xl font-bold text-wine-950 block">
                {pkgStats.total}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-neutral-dark block">
                Dalam Review
              </span>
              <strong className="font-serif text-xl font-bold text-amber-700 block">
                {pkgStats.review}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-neutral-dark block">
                ACC (Antrian)
              </span>
              <strong className="font-serif text-xl font-bold text-sky-700 block">
                {pkgStats.ready}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-2xs space-y-1">
              <span className="text-[10px] font-mono uppercase text-neutral-dark block">
                Selesai (Done)
              </span>
              <strong className="font-serif text-xl font-bold text-emerald-700 block">
                {pkgStats.done}
              </strong>
            </div>
          </div>

          {/* Search & Filter */}
          <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-sm flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari ID pengajuan, nama kegiatan, PJ, atau instansi..."
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>
            <select
              value={subFilterStatus}
              onChange={(e) => setSubFilterStatus(e.target.value as typeof subFilterStatus)}
              className="px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
            >
              <option value="all">Semua Status ({pkgStats.total})</option>
              <option value="review">Menunggu Review / Gate 1 ({pkgStats.review})</option>
              <option value="rejected_or_rev">Revisi / Ditolak</option>
              <option value="ready">ACC / Siap Tayang ({pkgStats.ready})</option>
              <option value="done">Selesai / Done ({pkgStats.done})</option>
            </select>
          </div>

          {/* Applicants Table */}
          <div className="rounded-3xl bg-white border border-[#E9E1DC] shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF6F3] border-b border-[#E2D7D0] text-[11px] font-mono uppercase tracking-wider text-neutral-dark">
                  <th className="py-3.5 px-4">ID &amp; Kegiatan</th>
                  <th className="py-3.5 px-4">Penanggung Jawab</th>
                  <th className="py-3.5 px-4">Tanggal Event</th>
                  <th className="py-3.5 px-4">Status 2-Gate</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE7E2] text-xs">
                {filteredPkgSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-neutral-dark">
                      Belum ada pengaju yang sesuai dengan filter paket ini.
                    </td>
                  </tr>
                ) : (
                  filteredPkgSubmissions.map((sub) => {
                    const badge = getGateBadge(sub);
                    return (
                      <tr key={sub.id} className="hover:bg-[#FCF8F6]/70">
                        <td className="py-3.5 px-4">
                          <span className="font-mono text-[10px] font-bold text-brand-burgundy block">
                            {sub.tracking_code}
                          </span>
                          <strong className="font-serif text-sm text-wine-950 block">
                            {sub.event_name}
                          </strong>
                        </td>
                        <td className="py-3.5 px-4">
                          <strong className="text-wine-950 block">{sub.applicant_name}</strong>
                          <span className="text-[11px] text-neutral-dark block">
                            {sub.organization} • {sub.contact_phone}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-wine-950 whitespace-nowrap">
                          {sub.requested_publish_date}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openReviewModal(sub)}
                            className="px-3.5 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{canReview ? "Review & ACC" : "Detail"}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== MODAL CREATE / EDIT PACKAGE ===================== */}
      <EditorialModal
        isOpen={pkgModalOpen}
        onClose={() => setPkgModalOpen(false)}
        title={editingPkgId ? "Edit Paket Media Partner" : "Tambah Paket Media Partner"}
        subtitle="Atur harga/QRIS (untuk paket berbayar) atau daftar persyaratan (untuk paket gratis)."
        maxWidth="lg"
      >
        <form onSubmit={handleSavePackage} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950 block">Nama Paket *</label>
              <input
                type="text"
                required
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                placeholder="Contoh: Paket Gold / Paket Komunitas Gratis"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950 block">Tipe Paket *</label>
              <div className="grid grid-cols-2 gap-2">
                {(["Gratis", "Berbayar"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPkgType(t)}
                    className={`py-2.5 rounded-xl border font-semibold transition-all ${
                      pkgType === t
                        ? "bg-brand-burgundy text-white border-brand-burgundy"
                        : "bg-white text-wine-950 border-[#E9E1DC]"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950 block">Deskripsi Paket</label>
            <textarea
              rows={2}
              value={pkgDescription}
              onChange={(e) => setPkgDescription(e.target.value)}
              placeholder="Jelaskan peruntukan paket ini (misal: Cocok untuk seminar nasional & kompetisi kampus)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950 resize-none"
            />
          </div>

          {/* Dynamic Benefits */}
          <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-wine-950">Daftar Benefit Paket</label>
              <button
                type="button"
                onClick={() => setPkgBenefits((prev) => [...prev, ""])}
                className="px-2.5 py-1 rounded-full bg-white border border-[#E2D7D0] text-brand-burgundy font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Tambah Benefit
              </button>
            </div>
            {pkgBenefits.map((b, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={b}
                  onChange={(e) =>
                    setPkgBenefits((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Benefit #${idx + 1} (contoh: 2x Instagram Story + 1x Feed)`}
                  className="flex-1 px-3 py-2 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
                />
                {pkgBenefits.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPkgBenefits((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100"
                    aria-label="Hapus benefit"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Conditional: Berbayar -> Harga & Upload QRIS */}
          {pkgType === "Berbayar" ? (
            <div className="p-4 rounded-2xl bg-gold-50/50 border border-gold-300 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950 block">Harga Paket (Rp) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pkgPrice}
                    onChange={(e) => setPkgPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white font-mono text-wine-950"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950 block">
                    Catatan Pembayaran (Opsional)
                  </label>
                  <input
                    type="text"
                    value={pkgQrisNote}
                    onChange={(e) => setPkgQrisNote(e.target.value)}
                    placeholder="Contoh: a.n. HIPMI PT Telkom / Mandiri 123456"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
                  />
                </div>
              </div>
              <FileUploadField
                category="medpart_qris"
                entityId={editingPkgId || "new-pkg-qris"}
                label="Upload QRIS Paket (Maks 5 MB → dikompres ≤ 1 MB)"
                accept="image/jpeg,image/png,image/webp"
                previewUrl={pkgQrisUrl || undefined}
                onUploaded={(res) => {
                  setPkgQrisKey(res.objectKey);
                  if (res.publicUrl) setPkgQrisUrl(res.publicUrl);
                }}
              />
            </div>
          ) : (
            /* Conditional: Gratis -> Dynamic Requirements */
            <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <label className="font-semibold text-wine-950 block">
                    Persyaratan Paket Gratis (otomatis jadi kolom link bukti pengaju)
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => setPkgRequirements((prev) => [...prev, ""])}
                  className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800 font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Tambah Syarat
                </button>
              </div>
              {pkgRequirements.map((req, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={req}
                    onChange={(e) =>
                      setPkgRequirements((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v)),
                      )
                    }
                    placeholder={`Syarat #${idx + 1} (contoh: Bukti Follow IG @hipmi.telkom)`}
                    className="flex-1 px-3 py-2 rounded-xl border border-[#E9E1DC] bg-white text-wine-950"
                  />
                  {pkgRequirements.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPkgRequirements((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100"
                      aria-label="Hapus syarat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={pkgActive}
              onChange={(e) => setPkgActive(e.target.checked)}
            />
            <span className="font-semibold text-wine-950">
              Tayangkan paket di katalog publik sekarang
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#EFE7E2]">
            <button
              type="button"
              onClick={() => setPkgModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] text-neutral-dark font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={pkgSaving}
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold shadow-sm disabled:opacity-60"
            >
              {pkgSaving ? "Menyimpan..." : editingPkgId ? "Simpan Perubahan" : "Simpan Paket"}
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* ===================== MODAL 2-GATE REVIEW SUBMISSION ===================== */}
      <EditorialModal
        isOpen={Boolean(liveSelected)}
        onClose={() => setSelectedSubId(null)}
        title={liveSelected?.event_name || "Review Media Partner"}
        subtitle={
          liveSelected
            ? `ID: ${liveSelected.tracking_code} • ${liveSelected.package_name} (${liveSelected.package_type})`
            : ""
        }
        maxWidth="lg"
      >
        {liveSelected && (() => {
          const isPaid = liveSelected.package_type === "Berbayar";
          const gate1Ok = isGate1Approved(liveSelected);
          const gate1Rej = isGate1Rejected(liveSelected);
          const docOk = liveSelected.document_status === "approved";
          const isDone = liveSelected.status === "published";

          return (
            <div className="space-y-4 text-xs">
              {/* Applicant & Event Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC]">
                <div>
                  <span className="text-[10px] font-mono uppercase text-neutral-dark block">
                    Penanggung Jawab &amp; Instansi
                  </span>
                  <strong className="text-wine-950 block">{liveSelected.applicant_name}</strong>
                  <span className="text-neutral-dark block">{liveSelected.organization}</span>
                  <span className="font-mono text-wine-900 block mt-0.5">
                    {liveSelected.contact_phone} • {liveSelected.contact_email}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-mono uppercase text-neutral-dark block">
                    Detail Kegiatan &amp; Jadwal
                  </span>
                  <strong className="font-mono text-brand-burgundy inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> {liveSelected.requested_publish_date}
                  </strong>
                  {liveSelected.event_instagram && (
                    <span className="text-wine-950 block mt-0.5">
                      Instagram: <strong>{liveSelected.event_instagram}</strong>
                    </span>
                  )}
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {liveSelected.proposal_link && (
                      <a
                        href={liveSelected.proposal_link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Proposal/TOR
                      </a>
                    )}
                    {liveSelected.poster_url && (
                      <a
                        href={liveSelected.poster_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Poster Kegiatan
                      </a>
                    )}
                  </div>
                </div>
                {liveSelected.event_description && (
                  <div className="sm:col-span-2 pt-2 border-t border-[#EFE7E2] text-wine-900 leading-relaxed">
                    {liveSelected.event_description}
                  </div>
                )}
              </div>

              {/* GATE 1: PEMBAYARAN OR PERSYARATAN */}
              <div className="p-4 rounded-2xl border border-[#E2D7D0] bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-wine-950 font-serif text-sm flex items-center gap-1.5">
                    {isPaid ? (
                      <QrCode className="w-4 h-4 text-brand-burgundy" />
                    ) : (
                      <FileCheck className="w-4 h-4 text-emerald-700" />
                    )}
                    <span>
                      Tahap 1: Verifikasi {isPaid ? "Pembayaran QRIS" : "Persyaratan Paket Gratis"}
                    </span>
                  </strong>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      gate1Ok
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : gate1Rej
                          ? "bg-rose-50 text-rose-800 border-rose-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {gate1Ok ? "Sudah ACC" : gate1Rej ? "Ditolak" : "Menunggu Review"}
                  </span>
                </div>

                {isPaid ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#FCF8F6] border border-[#EFE7E2]">
                      <span>
                        Nominal Tagihan:{" "}
                        <strong className="font-mono text-brand-burgundy">
                          {formatRupiah(liveSelected.amount)}
                        </strong>
                      </span>
                      {liveSelected.payment_proof_url ? (
                        <button
                          type="button"
                          disabled={proofLoading}
                          onClick={() =>
                            void handleLoadProofPreview(liveSelected.payment_proof_url || "")
                          }
                          className="px-3 py-1.5 rounded-full bg-white border border-[#E2D7D0] text-brand-burgundy font-semibold hover:bg-gold-50"
                        >
                          {proofLoading ? "Memuat..." : "Lihat Bukti Bayar"}
                        </button>
                      ) : (
                        <span className="text-rose-600 font-semibold">Bukti belum diunggah</span>
                      )}
                    </div>

                    {proofPreviewUrl && (
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2 text-center">
                        <img
                          src={proofPreviewUrl}
                          alt="Bukti Pembayaran"
                          className="max-h-60 mx-auto rounded-lg object-contain"
                        />
                        <a
                          href={proofPreviewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" /> Buka Ukuran Penuh
                        </a>
                      </div>
                    )}

                    {liveSelected.payment_reject_reason && (
                      <p className="text-[11px] text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                        Alasan penolakan sebelumnya: {liveSelected.payment_reject_reason}
                      </p>
                    )}

                    {canReview && !gate1Ok && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={rejectReasonInput}
                          onChange={(e) => setRejectReasonInput(e.target.value)}
                          placeholder="Isi alasan jika menolak bukti pembayaran (misal: nominal kurang / blur)..."
                          className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] bg-[#FCF8F6] text-wine-950"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void handleSubmissionAction(liveSelected.id, "approve_payment")
                            }
                            className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> ACC Pembayaran
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy || !rejectReasonInput.trim()}
                            onClick={() =>
                              void handleSubmissionAction(
                                liveSelected.id,
                                "reject_payment",
                                rejectReasonInput.trim(),
                              )
                            }
                            className="px-4 py-2 rounded-full bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Tolak Pembayaran
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {(liveSelected.requirement_proofs?.length ?? 0) === 0 ? (
                      <p className="text-neutral-dark italic">
                        Tidak ada lampiran bukti persyaratan pada pengajuan ini.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {liveSelected.requirement_proofs?.map((req, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-xl bg-[#FCF8F6] border border-[#EFE7E2] flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="font-semibold text-wine-950">
                              {idx + 1}. {req.requirement_label}
                            </span>
                            <a
                              href={req.proof_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-brand-burgundy font-semibold hover:underline inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" /> Cek Link Bukti
                            </a>
                          </div>
                        ))}
                      </div>
                    )}

                    {liveSelected.requirement_reject_reason && (
                      <p className="text-[11px] text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                        Alasan penolakan sebelumnya: {liveSelected.requirement_reject_reason}
                      </p>
                    )}

                    {canReview && !gate1Ok && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={rejectReasonInput}
                          onChange={(e) => setRejectReasonInput(e.target.value)}
                          placeholder="Isi alasan jika menolak persyaratan (misal: link private / belum follow)..."
                          className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] bg-[#FCF8F6] text-wine-950"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void handleSubmissionAction(liveSelected.id, "approve_requirement")
                            }
                            className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> ACC Persyaratan
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy || !rejectReasonInput.trim()}
                            onClick={() =>
                              void handleSubmissionAction(
                                liveSelected.id,
                                "reject_requirement",
                                rejectReasonInput.trim(),
                              )
                            }
                            className="px-4 py-2 rounded-full bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Tolak Persyaratan
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* GATE 2: REVIEW DOKUMEN & MATERI */}
              <div className="p-4 rounded-2xl border border-[#E2D7D0] bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-wine-950 font-serif text-sm flex items-center gap-1.5">
                    {!gate1Ok && <Lock className="w-4 h-4 text-neutral-light" />}
                    <span>Tahap 2: Verifikasi Dokumen &amp; Materi Kegiatan</span>
                  </strong>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      docOk
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : liveSelected.document_status === "revision_needed"
                          ? "bg-amber-50 text-amber-900 border-amber-200"
                          : liveSelected.document_status === "rejected"
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : "bg-stone-100 text-stone-700 border-stone-200"
                    }`}
                  >
                    {docOk
                      ? "Dokumen ACC"
                      : liveSelected.document_status === "revision_needed"
                        ? "Perlu Revisi"
                        : liveSelected.document_status === "rejected"
                          ? "Ditolak"
                          : "Menunggu Review"}
                  </span>
                </div>

                {!gate1Ok ? (
                  <p className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-neutral-dark">
                    Selesaikan <strong>{isPaid ? "ACC Pembayaran" : "ACC Persyaratan"}</strong> pada Tahap 1 terlebih dahulu sebelum meninjau dan meng-ACC dokumen.
                  </p>
                ) : (
                  <>
                    {liveSelected.document_revision_reason && (
                      <p className="text-[11px] text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                        Catatan revisi/penolakan: {liveSelected.document_revision_reason}
                      </p>
                    )}

                    {canReview && !isDone && (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={revisionReasonInput}
                          onChange={(e) => setRevisionReasonInput(e.target.value)}
                          placeholder="Isi alasan revisi / catatan jika meminta pengaju memperbaiki dokumen atau poster..."
                          className="w-full px-3 py-2 rounded-xl border border-[#E9E1DC] bg-[#FCF8F6] text-wine-950 resize-none"
                        />
                        <div className="flex flex-wrap gap-2">
                          {!docOk && (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void handleSubmissionAction(liveSelected.id, "approve_document")
                              }
                              className="px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> ACC Dokumen (Masuk Antrian)
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={actionBusy || !revisionReasonInput.trim()}
                            onClick={() =>
                              void handleSubmissionAction(
                                liveSelected.id,
                                "request_document_revision",
                                revisionReasonInput.trim(),
                              )
                            }
                            className="px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" /> Minta Revisi
                          </button>
                          {docOk && (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void handleSubmissionAction(liveSelected.id, "mark_published")
                              }
                              className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                            >
                              <Clock className="w-3.5 h-3.5" /> Sudah Dikerjakan (Done)
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })()}
      </EditorialModal>
    </div>
  );
}
