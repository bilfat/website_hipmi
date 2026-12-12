import ExcelJS from "exceljs";
import { requireCadreVerifier, throwMappedDbError } from "@/lib/server/admin-domain";
import {
  normalizeNimCell,
  validateNimBatch,
} from "@/lib/server/cadre-registry-sync";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new ApiError(400, "File Excel (.xlsx) atau CSV wajib diunggah", "MISSING_FILE");
    }

    if (file.size === 0) {
      throw new ApiError(400, "File yang diunggah kosong", "EMPTY_FILE");
    }

    if (file.size > MAX_EXCEL_BYTES) {
      throw new ApiError(400, "Ukuran file maksimal 2 MB", "FILE_TOO_LARGE");
    }

    const fileName = file.name.toLowerCase();
    const extractedRows: Array<{ rowNumber: number; nim: string }> = [];

    if (fileName.endsWith(".csv") || fileName.endsWith(".txt")) {
      const text = await file.text();
      const lines = text.split(/\r?\n/);
      lines.forEach((rawLine, idx) => {
        const firstCol = rawLine.split(/[;,]/)[0]?.replace(/^["']|["']$/g, "").trim() ?? "";
        if (!firstCol) return;
        if (idx === 0 && /^nim$/i.test(firstCol)) return;
        extractedRows.push({ rowNumber: idx + 1, nim: firstCol });
      });
    } else if (fileName.endsWith(".xlsx")) {
      const arrayBuf = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuf);

      const sheet =
        workbook.getWorksheet("Daftar_NIM") ?? workbook.worksheets[0];

      if (!sheet) {
        throw new ApiError(400, "Sheet Excel tidak ditemukan", "EMPTY_WORKBOOK");
      }

      // Detect which column contains "NIM" in row 1 (default column 1)
      let nimColIdx = 1;
      const headerRow = sheet.getRow(1);
      headerRow.eachCell((cell, colNumber) => {
        const headerText = normalizeNimCell(cell.value).toLowerCase();
        if (headerText === "nim" || headerText.includes("nim")) {
          nimColIdx = colNumber;
        }
      });

      sheet.eachRow((row, rowNumber) => {
        const val = normalizeNimCell(row.getCell(nimColIdx).value);
        if (!val) return;
        if (rowNumber === 1 && /^nim/i.test(val)) return;
        extractedRows.push({ rowNumber, nim: val });
      });
    } else {
      throw new ApiError(
        400,
        "Format file tidak didukung. Gunakan file template .xlsx atau .csv.",
        "UNSUPPORTED_FILE_TYPE",
      );
    }

    if (extractedRows.length === 0) {
      throw new ApiError(
        400,
        "Tidak ditemukan baris NIM di dalam file yang diunggah.",
        "NO_ROWS_FOUND",
      );
    }

    if (extractedRows.length > 500) {
      throw new ApiError(
        400,
        "Maksimal 500 baris NIM per unggahan Excel.",
        "TOO_MANY_ROWS",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: existingRows, error: regErr } = await admin
      .from("cadre_registry")
      .select("nim");

    if (regErr) {
      throwMappedDbError(regErr, {
        defaultMessage: "Gagal memeriksa NIM yang sudah terdaftar",
      });
    }

    const existingSet = new Set<string>(
      ((existingRows ?? []) as Array<{ nim: string }>).map((r) =>
        r.nim.trim().toLowerCase(),
      ),
    );

    const validation = validateNimBatch(extractedRows, existingSet);

    return apiOk({
      rows: extractedRows,
      validation,
    });
  } catch (error) {
    return apiError(error);
  }
}
