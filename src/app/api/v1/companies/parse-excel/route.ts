import ExcelJS from "exceljs";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import {
  type CompanyImportRow,
  normalizeCompanyName,
  normalizeExcelCellText,
  validateCompanyBatch,
} from "@/lib/server/company-sync";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 2 * 1024 * 1024;

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canManagePartnerships) {
      throw new ApiError(
        403,
        "Hanya pengampu Partnership yang dapat mengimpor Excel sponsor",
        "FORBIDDEN",
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      throw new ApiError(
        400,
        "File Excel (.xlsx) atau CSV wajib diunggah",
        "MISSING_FILE",
      );
    }
    if (file.size === 0) {
      throw new ApiError(400, "File yang diunggah kosong", "EMPTY_FILE");
    }
    if (file.size > MAX_EXCEL_BYTES) {
      throw new ApiError(400, "Ukuran file maksimal 2 MB", "FILE_TOO_LARGE");
    }

    const fileName = file.name.toLowerCase();
    const extractedRows: CompanyImportRow[] = [];

    if (fileName.endsWith(".csv") || fileName.endsWith(".txt")) {
      const text = await file.text();
      const lines = text.split(/\r?\n/);
      const firstNonEmpty = lines.find((l) => l.trim().length > 0) || "";
      const delimiter = firstNonEmpty.includes(";") ? ";" : ",";
      lines.forEach((rawLine, idx) => {
        if (!rawLine.trim()) return;
        const cols = parseCsvLine(rawLine, delimiter);
        const category = cols[0] ?? "";
        const name = cols[1] ?? "";
        if (
          idx === 0 &&
          /kategori/i.test(category) &&
          /nama|perusahaan/i.test(name)
        ) {
          return;
        }
        if (!name && !category) return;
        extractedRows.push({
          rowNumber: idx + 1,
          category: category || "Sponsor",
          name,
          social_media_url: cols[2] ?? "",
          email: cols[3] ?? "",
          whatsapp_number: cols[4] ?? "",
          address: cols[5] ?? "",
          pic_private_name: cols[6] ?? "",
        });
      });
    } else if (fileName.endsWith(".xlsx")) {
      const arrayBuf = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuf);
      const sheet =
        workbook.getWorksheet("Data_Sponsor") ?? workbook.worksheets[0];
      if (!sheet) {
        throw new ApiError(400, "Sheet Excel tidak ditemukan", "EMPTY_WORKBOOK");
      }

      // Auto-detect column indices by row 1 headers, fallback to 1..7 template order
      const colIdx = {
        category: 1,
        name: 2,
        social: 3,
        email: 4,
        wa: 5,
        address: 6,
        pic: 7,
      };
      const headerRow = sheet.getRow(1);
      headerRow.eachCell((cell, colNumber) => {
        const h = normalizeExcelCellText(cell.value).toLowerCase();
        if (h.includes("kategori")) colIdx.category = colNumber;
        else if (h.includes("perusahaan") || h === "nama") colIdx.name = colNumber;
        else if (h.includes("sosial") || h.includes("social") || h.includes("link"))
          colIdx.social = colNumber;
        else if (h.includes("email")) colIdx.email = colNumber;
        else if (h.includes("wa") || h.includes("whatsapp")) colIdx.wa = colNumber;
        else if (h.includes("alamat") || h.includes("address"))
          colIdx.address = colNumber;
        else if (h.includes("pic")) colIdx.pic = colNumber;
      });

      sheet.eachRow((row, rowNumber) => {
        const category = normalizeExcelCellText(row.getCell(colIdx.category).value);
        const name = normalizeExcelCellText(row.getCell(colIdx.name).value);
        const social = normalizeExcelCellText(row.getCell(colIdx.social).value);
        const email = normalizeExcelCellText(row.getCell(colIdx.email).value);
        const wa = normalizeExcelCellText(row.getCell(colIdx.wa).value);
        const address = normalizeExcelCellText(row.getCell(colIdx.address).value);
        const pic = normalizeExcelCellText(row.getCell(colIdx.pic).value);

        if (
          rowNumber === 1 &&
          /kategori/i.test(category) &&
          /nama|perusahaan/i.test(name)
        ) {
          return;
        }
        if (!name && !category && !email && !address) return;

        extractedRows.push({
          rowNumber,
          category: category || "Sponsor",
          name,
          social_media_url: social,
          email,
          whatsapp_number: wa,
          address,
          pic_private_name: pic,
        });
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
        "Tidak ada baris data perusahaan yang ditemukan di file.",
        "NO_DATA_FOUND",
      );
    }
    if (extractedRows.length > 500) {
      throw new ApiError(
        400,
        "Maksimal 500 perusahaan per unggahan.",
        "TOO_MANY_ROWS",
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: existingRows, error: existingErr } = await admin
      .from("company_partners")
      .select("name");
    if (existingErr) {
      throwMappedDbError(existingErr, {
        defaultMessage: "Gagal memeriksa duplikat database sponsor",
      });
    }

    const existingNormSet = new Set(
      ((existingRows ?? []) as Array<{ name: string }>).map((r) =>
        normalizeCompanyName(r.name),
      ),
    );
    const validation = validateCompanyBatch(extractedRows, existingNormSet);

    return apiOk({
      rows: extractedRows,
      validation,
    });
  } catch (error) {
    return apiError(error);
  }
}
