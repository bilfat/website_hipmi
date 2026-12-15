export type CompanyIssueReason =
  | "already_in_database"
  | "in_batch_duplicate"
  | "invalid_name"
  | "missing_category";

export interface CompanyImportRow {
  rowNumber: number;
  category: string;
  name: string;
  social_media_url: string;
  email: string;
  whatsapp_number: string;
  address: string;
  pic_private_name: string;
}

export interface CompanyBatchIssue {
  index: number;
  rowNumber: number;
  name: string;
  reason: CompanyIssueReason;
  message: string;
  duplicateOfRow?: number;
}

export interface CompanyBatchValidationResult {
  valid: boolean;
  totalCount: number;
  validCount: number;
  issueCount: number;
  issues: CompanyBatchIssue[];
  cleanRows: CompanyImportRow[];
}

export function normalizeCompanyName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeExcelCellText(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return "";
    return String(Math.trunc(raw));
  }
  if (typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    if ("hyperlink" in rec && typeof rec.text === "string") {
      return rec.text.trim();
    }
    if ("text" in rec && typeof rec.text === "string") {
      return rec.text.trim();
    }
    if ("result" in rec) {
      return normalizeExcelCellText(rec.result);
    }
  }
  return String(raw).trim();
}

export function validateCompanyBatch(
  rows: CompanyImportRow[],
  existingNormalizedNames: Set<string>,
): CompanyBatchValidationResult {
  const issues: CompanyBatchIssue[] = [];
  const cleanRows: CompanyImportRow[] = [];
  const seenInBatch = new Map<string, number>();

  rows.forEach((row, index) => {
    const cleanName = row.name.trim().replace(/\s+/g, " ");
    const cleanCategory = row.category.trim().replace(/\s+/g, " ") || "Sponsor";
    const norm = normalizeCompanyName(cleanName);

    if (cleanName.length < 2) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        reason: "invalid_name",
        message: "Nama perusahaan minimal 2 karakter.",
      });
      return;
    }

    if (cleanCategory.length < 2) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        reason: "missing_category",
        message: "Kategori perusahaan wajib diisi minimal 2 karakter.",
      });
      return;
    }

    const firstRow = seenInBatch.get(norm);
    if (firstRow !== undefined) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        reason: "in_batch_duplicate",
        message: `Duplikat nama perusahaan dengan baris #${firstRow} pada file ini.`,
        duplicateOfRow: firstRow,
      });
      return;
    }

    seenInBatch.set(norm, row.rowNumber);

    if (existingNormalizedNames.has(norm)) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        reason: "already_in_database",
        message: "Nama perusahaan ini sudah terdaftar di Database Sponsor.",
      });
      return;
    }

    cleanRows.push({
      rowNumber: row.rowNumber,
      category: cleanCategory,
      name: cleanName,
      social_media_url: row.social_media_url.trim(),
      email: row.email.trim(),
      whatsapp_number: row.whatsapp_number.trim(),
      address: row.address.trim(),
      pic_private_name: row.pic_private_name.trim(),
    });
  });

  return {
    valid: issues.length === 0 && cleanRows.length > 0,
    totalCount: rows.length,
    validCount: cleanRows.length,
    issueCount: issues.length,
    issues,
    cleanRows,
  };
}
