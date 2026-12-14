"use client";

import { useState } from "react";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeFundRequestFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { FundRequestDetailModal } from "@/components/organization/finance-modals";
import { FundRequest } from "@/types/domain";
import {
  ChevronLeft,
  CheckCircle2,
  Send,
  ArrowRight,
  Download,
} from "lucide-react";

export default function FinanceDisbursementsPage() {
  const { store, permissions, patchPayload } = useAppData();

  const approvedRequests = store.fund_requests.filter(
    (r) =>
      r.status === "approved" ||
      r.status === "partially_disbursed" ||
      r.status === "fully_disbursed" ||
      r.status === "settled"
  );

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<FundRequest | null>(null);

  const handleDownloadProof = async (key: string) => {
    try {
      const res = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/storage/presign-download?key=${encodeURIComponent(key)}`,
      );
      if (res.downloadUrl) window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal membuka bukti transfer.");
    }
  };

  const handleTransferTranche = (requestId: string) => {
    const request = store.fund_requests.find((r) => r.id === requestId);
    if (!request) return;
    setSelectedRequest(request);
  };

  const handleConfirmReceipt = async (requestId: string, trancheIndex: number) => {
    const request = store.fund_requests.find((r) => r.id === requestId);
    if (!request) return; const tranche = request.tranches[trancheIndex] as
      | (typeof request.tranches[number] & { id?: string })
      | undefined;
    if (!request || !tranche?.id) return;
    try {
      const res = await apiFetch<{ request: Record<string, unknown> }>(
        `/api/v1/finance/fund-requests/${encodeURIComponent(requestId)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { action: "confirm_tranche", tranche_id: tranche.id },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        fundRequests: upsertEntityInSlice(
          prev.fundRequests,
          normalizeFundRequestFromApi(
            res.request,
            prev.fundRequests.find((item) => item.id === requestId),
          ),
        ),
      }));
      setActionNotice(
        `Penerimaan dana termin #${tranche.tranche_number} telah dikonfirmasi oleh panitia pelaksana!`
      );
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Gagal mengonfirmasi penerimaan dana.");
    }
  };

  const handleMarkSettled = async (requestId: string) => {
    const request = store.fund_requests.find((r) => r.id === requestId);
    if (!request || !permissions?.isBendum) return;

    try {
      const res = await apiFetch<{ request: Record<string, unknown> }>(
        `/api/v1/finance/fund-requests/${encodeURIComponent(requestId)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { action: "settle" },
        },
      );
      patchPayload((prev) => ({
        ...prev,
        fundRequests: upsertEntityInSlice(
          prev.fundRequests,
          normalizeFundRequestFromApi(
            res.request,
            prev.fundRequests.find((item) => item.id === requestId),
          ),
        ),
      }));
      setActionNotice(`Pengajuan dana "${request.purpose}" resmi ditandai Tuntas (settled) oleh Bendum!`);
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "Gagal menandai pengajuan tuntas.");
    }
  };

  return (
    <OrganizationShell>
      <div className="space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-wine-100 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href="/organization/finance"
                className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Keuangan
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950">
              Pencairan & Penerimaan Dana (Disbursements)
            </h1>
            <p className="text-xs text-wine-600 mt-1">
              Tata kelola pencairan bertahap per termin, pencatatan bukti transfer, dan konfirmasi tanda terima oleh unit pelaksana.
            </p>
          </div>

          <Link
            href="/organization/finance/transactions"
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            Lihat Kas Keluar <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {actionNotice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Requests & Tranches List */}
        <div className="space-y-4">
          {approvedRequests.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white border border-wine-100 text-wine-500 text-xs">
              Belum ada pengajuan dana yang disetujui untuk dicairkan.
            </div>
          ) : (
            approvedRequests.map((req) => (
              <div
                key={req.id}
                className="p-6 rounded-2xl bg-white border border-wine-100 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-wine-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          req.status === "fully_disbursed"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {req.status.replace(/_/g, " ")}
                      </span>
                      <span className="text-xs font-medium text-wine-600">{req.unit_name}</span>
                    </div>
                    <h3 className="font-bold text-wine-950 font-display text-base">
                      {req.purpose}
                    </h3>
                  </div>

                  <div className="text-right space-y-2">
                    <div>
                      <span className="text-xs text-wine-500">Total Anggaran Disetujui:</span>
                      <p className="font-mono font-bold text-base text-brand-burgundy">
                        Rp {(req.approved_amount || req.requested_amount).toLocaleString("id-ID")}
                      </p>
                    </div>
                    {permissions?.isBendum &&
                      (req.status === "approved" || req.status === "partially_disbursed") && (
                        <button
                          type="button"
                          onClick={() => handleTransferTranche(req.id)}
                          className="px-3.5 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Cairkan Termin Baru</span>
                        </button>
                      )}
                    {permissions?.isBendum && req.status === "fully_disbursed" && (
                      <button
                        type="button"
                        onClick={() => handleMarkSettled(req.id)}
                        className="px-3.5 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Tandai Tuntas (settled)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Tranches Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {req.tranches.map((tranche, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border border-wine-100 bg-surface-base space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-wine-900">
                          Termin #{tranche.tranche_number}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            tranche.disbursement_status === "confirmed"
                              ? "bg-emerald-100 text-emerald-800"
                              : tranche.disbursement_status === "transferred"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {tranche.disbursement_status}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-wine-500">Nominal Termin:</span>
                        <span className="font-mono font-bold text-sm text-wine-900">
                          Rp {tranche.amount.toLocaleString("id-ID")}
                        </span>
                      </div>

                      <div className="text-[11px] text-wine-500 space-y-0.5 pt-1 border-t border-wine-100">
                        <p>
                          Transfer: {tranche.transferred_at ? new Date(tranche.transferred_at).toLocaleDateString("id-ID") : "Belum"}
                        </p>
                        <p>
                          Diterima: {tranche.confirmed_at ? new Date(tranche.confirmed_at).toLocaleDateString("id-ID") : "Belum Konfirmasi"}
                        </p>
                      </div>

                      {/* Action buttons per tranche */}
                      <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                        {tranche.proof_object_key && (
                          <button
                            type="button"
                            onClick={() => void handleDownloadProof(tranche.proof_object_key!)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-wine-200 text-wine-800 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" /> Bukti Transfer
                          </button>
                        )}
                        {tranche.disbursement_status === "pending" && permissions?.isBendum && (
                          <button
                            type="button"
                            onClick={() => handleTransferTranche(req.id)}
                            className="w-full py-1.5 rounded-lg bg-brand-burgundy hover:bg-wine-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-all"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Transfer Termin (Bendum)
                          </button>
                        )}

                        {tranche.disbursement_status === "transferred" && (
                          <button
                            type="button"
                            onClick={() => handleConfirmReceipt(req.id, idx)}
                            className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-all"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Konfirmasi Dana Diterima (Unit)
                          </button>
                        )}

                        {tranche.disbursement_status === "confirmed" && (
                          <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1 py-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Tuntas & Dikonfirmasi
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <FundRequestDetailModal
        request={selectedRequest}
        onClose={() => setSelectedRequest(null)}
        store={store}
        isBendum={Boolean(permissions?.isBendum)}
        canConfirmReceipt={true}
        onUpdated={(msg) => setActionNotice(msg)}
      />
    </OrganizationShell>
  );
}
