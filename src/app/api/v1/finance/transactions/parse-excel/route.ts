import ExcelJS from "exceljs";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { FinanceTransferKind } from "@/types/domain";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 2 * 1024 * 1024;

function normalizeCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === "object" && "text" in (val as Record<string, unknown>)) {
    return String((val as { text?: unknown }).text ?? "").trim();
  }
  if (typeof val === "object" && "result" in (val as Record<string, unknown>)) {
    return normalizeCell((val as { result?: unknown }).result);
  }
  return String(val).trim();
}

function parseAmount(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function parseDateIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, d, m, y] = slashMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  return null;
}

function resolveTransferKind(
  rawKat: string,
  txType: "income" | "expense" | null,
): { kind: FinanceTransferKind; error?: string } {
  const k = rawKat.trim().toLowerCase();
  if (!k || k === "umum" || k === "biasa" || k === "internal") {
    return { kind: "standard" };
  }
  if (k.includes("terima") && k.includes("bendum")) {
    if (txType && txType !== "income") {
      return { kind: "unit_claim_from_bendum", error: "'Terima dari Bendum' harus berjenis Pemasukan" };
    }
    return { kind: "unit_claim_from_bendum" };
  }
  if ((k.includes("setor") || k.includes("kirim")) && k.includes("bendum")) {
    if (txType && txType !== "expense") {
      return { kind: "unit_to_bendum", error: "'Setor ke Bendum' harus berjenis Pengeluaran" };
    }
    return { kind: "unit_to_bendum" };
  }
  return { kind: "standard" };
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export interface ParsedFinanceExcelRow {
  rowNumber: number;
  activity_name: string;
  type: "income" | "expense";
  transfer_kind: FinanceTransferKind;
  category: string;
  tx_date: string;
  amount: number;
  description: string;
  proof_external_url: string;
  issues: string[];
  warnings: string[];
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization) {
      throw new ApiError(403, "Akses impor Excel keuangan ditolak", "FORBIDDEN");
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const projectId = (formData.get("project_id") as string | null)?.trim() || null;
    const compartmentId = (formData.get("compartment_id") as string | null)?.trim() || null;
    const fieldId = (formData.get("field_id") as string | null)?.trim() || null;

    if (!(file instanceof File)) {
      throw new ApiError(400, "File Excel (.xlsx/.csv) wajib diunggah", "FILE_REQUIRED");
    }
    if (file.size > MAX_EXCEL_BYTES) {
      throw new ApiError(400, "Ukuran file Excel maksimal 2 MB", "FILE_TOO_LARGE");
    }

    const rawRows: Array<{ rowNumber: number; cols: string[] }> = [];
    const fileNameLower = file.name.toLowerCase();

    if (fileNameLower.endsWith(".csv")) {
      const text = await file.text();
      const lines = text
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const delimiter = lines[0]?.includes(";") ? ";" : ",";
      lines.forEach((line, idx) => {
        if (idx === 0) return;
        rawRows.push({ rowNumber: idx + 1, cols: parseCsvLine(line, delimiter) });
      });
    } else {
      const buffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        throw new ApiError(400, "Sheet Excel tidak ditemukan", "EMPTY_WORKBOOK");
      }
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const cols: string[] = [];
        for (let c = 1; c <= 8; c++) {
          cols.push(normalizeCell(row.getCell(c).value));
        }
        if (cols.some((c) => c.length > 0)) {
          rawRows.push({ rowNumber, cols });
        }
      });
    }

    if (rawRows.length === 0) {
      throw new ApiError(400, "Tidak ada baris transaksi di dalam file Excel", "EMPTY_ROWS");
    }

    const admin = createSupabaseAdminClient();
    let existingQuery = admin
      .from("finance_transactions")
      .select("tx_date, type, wallet_scope, transfer_kind, activity_name, category, amount, status")
      .eq("cabinet_id", auth.perms.activeCabinetId ?? "")
      .eq("wallet_scope", "unit")
      .neq("status", "rejected");

    if (projectId) existingQuery = existingQuery.eq("project_id", projectId);
    else if (compartmentId) existingQuery = existingQuery.eq("compartment_id", compartmentId);
    else if (fieldId) existingQuery = existingQuery.eq("field_id", fieldId);

    const { data: existingRows } = await existingQuery;
    const existingList = (existingRows ?? []) as Array<{
      tx_date: string;
      type: string;
      transfer_kind?: string;
      activity_name?: string;
      category: string;
      amount: number;
    }>;

    let currentUnitBalance = existingList.reduce(
      (sum, r) => (r.type === "income" ? sum + Number(r.amount || 0) : sum - Number(r.amount || 0)),
      0,
    );

    const existingSignatures = new Set(
      existingList.map(
        (r) =>
          `${(r.activity_name || "").toLowerCase()}|${r.type}|${r.category.toLowerCase()}|${r.tx_date}|${r.amount}`,
      ),
    );
    const seenBatchSignatures = new Set<string>();

    const parsedRows: ParsedFinanceExcelRow[] = rawRows.map(({ rowNumber, cols }) => {
      const [
        rawActivity = "",
        rawType = "",
        rawTransfer = "",
        rawCategory = "",
        rawDate = "",
        rawNominal = "",
        rawDesc = "",
        rawProofLink = "",
      ] = cols;

      const issues: string[] = [];
      const warnings: string[] = [];

      const activityName = rawActivity.trim();
      if (!activityName) issues.push("Nama Kegiatan wajib diisi");

      const typeLower = rawType.trim().toLowerCase();
      let txType: "income" | "expense" | null = null;
      if (typeLower === "pemasukan" || typeLower === "income" || typeLower === "masuk") {
        txType = "income";
      } else if (typeLower === "pengeluaran" || typeLower === "expense" || typeLower === "keluar") {
        txType = "expense";
      } else {
        issues.push("Jenis harus 'Pemasukan' atau 'Pengeluaran'");
      }

      const transferParsed = resolveTransferKind(rawTransfer, txType);
      if (transferParsed.error) issues.push(transferParsed.error);

      const categoryLabel =
        rawCategory.trim() ||
        (transferParsed.kind === "unit_claim_from_bendum"
          ? "Terima dari Bendum"
          : transferParsed.kind === "unit_to_bendum"
            ? "Setor ke Bendum"
            : "");
      if (!categoryLabel) issues.push("Tujuan / Sumber wajib diisi");

      const isoDate = parseDateIso(rawDate);
      if (!isoDate) issues.push("Format Tanggal tidak valid (gunakan YYYY-MM-DD)");

      const amount = parseAmount(rawNominal);
      if (!amount || amount <= 0) issues.push("Nominal harus angka lebih dari 0");

      const sig = `${activityName.toLowerCase()}|${txType ?? ""}|${categoryLabel.toLowerCase()}|${isoDate ?? ""}|${amount}`;
      if (issues.length === 0) {
        if (existingSignatures.has(sig)) {
          issues.push("Duplikat dengan transaksi yang sudah tersimpan");
        } else if (seenBatchSignatures.has(sig)) {
          issues.push("Baris duplikat di dalam file Excel");
        }
        seenBatchSignatures.add(sig);

        // Anti-double-count check against existing Bendum -> Unit transfers
        if (transferParsed.kind === "unit_claim_from_bendum" && isoDate) {
          const dupTransfer = existingList.some(
            (r) =>
              (r.transfer_kind === "bendum_to_unit" ||
                r.transfer_kind === "unit_claim_from_bendum") &&
              Number(r.amount) === amount,
          );
          if (dupTransfer) {
            issues.push("Ditolak (Anti-Dobel): Dana dari Bendum dengan nominal ini sudah tercatat");
          }
        }
      }

      if (issues.length === 0 && txType) {
        currentUnitBalance += txType === "income" ? amount : -amount;
        if (currentUnitBalance < 0) {
          warnings.push(`Saldo unit menjadi minus (Rp ${currentUnitBalance.toLocaleString("id-ID")})`);
        }
      }

      if (!rawProofLink.trim()) {
        warnings.push("Link Bukti kosong (disarankan diisi untuk audit Bendum)");
      }

      return {
        rowNumber,
        activity_name: activityName,
        type: txType ?? "expense",
        transfer_kind: transferParsed.kind,
        category: categoryLabel,
        tx_date: isoDate ?? rawDate,
        amount,
        description: rawDesc.trim(),
        proof_external_url: rawProofLink.trim(),
        issues,
        warnings,
      };
    });

    const invalidCount = parsedRows.filter((r) => r.issues.length > 0).length;
    return apiOk({
      rows: parsedRows,
      summary: {
        totalCount: parsedRows.length,
        validCount: parsedRows.length - invalidCount,
        issueCount: invalidCount,
        projectedBalance: currentUnitBalance,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
