import ExcelJS from "exceljs";
import { validateRosterImportBatch, type RosterBatchInputRow } from "@/lib/project-roster";
import { throwMappedDbError } from "@/lib/server/admin-domain";
import { normalizeNimCell } from "@/lib/server/cadre-registry-sync";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertCanManageProjectOperations,
  assertProjectWritable,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;

    const admin = createSupabaseAdminClient();
    const project = await assertProjectWritable(admin, id);
    assertCanManageProjectOperations(auth.perms, project);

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
    const extractedRows: RosterBatchInputRow[] = [];

    if (fileName.endsWith(".csv") || fileName.endsWith(".txt")) {
      const text = await file.text();
      const lines = text.split(/\r?\n/);
      lines.forEach((rawLine, idx) => {
        if (!rawLine.trim()) return;
        const delimiter = rawLine.includes(";") ? ";" : ",";
        const cols = rawLine
          .split(delimiter)
          .map((c) => c.replace(/^["']|["']$/g, "").trim());
        const name = cols[0] ?? "";
        const nim = cols[1] ?? "";
        const role_title = cols[2] ?? "";
        if (!name && !nim && !role_title) return;
        if (idx === 0 && (/^nama/i.test(name) || /^nim$/i.test(nim))) return;
        extractedRows.push({
          rowNumber: idx + 1,
          name,
          nim,
          role_title,
        });
      });
    } else if (fileName.endsWith(".xlsx")) {
      const arrayBuf = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuf);

      const sheet =
        workbook.getWorksheet("Roster_Panitia") ?? workbook.worksheets[0];

      if (!sheet) {
        throw new ApiError(400, "Sheet Excel tidak ditemukan", "EMPTY_WORKBOOK");
      }

      let nameColIdx = 1;
      let nimColIdx = 2;
      let roleColIdx = 3;

      const headerRow = sheet.getRow(1);
      headerRow.eachCell((cell, colNumber) => {
        const text = normalizeNimCell(cell.value).toLowerCase();
        if (text.includes("nama")) nameColIdx = colNumber;
        else if (text.includes("nim")) nimColIdx = colNumber;
        else if (
          text.includes("jabatan") ||
          text.includes("divisi") ||
          text.includes("peran") ||
          text.includes("role")
        ) {
          roleColIdx = colNumber;
        }
      });

      sheet.eachRow((row, rowNumber) => {
        const name = normalizeNimCell(row.getCell(nameColIdx).value);
        const nim = normalizeNimCell(row.getCell(nimColIdx).value);
        const role_title = normalizeNimCell(row.getCell(roleColIdx).value);

        if (!name && !nim && !role_title) return;
        if (
          rowNumber === 1 &&
          (/^nama/i.test(name) || /^nim/i.test(nim) || /jabatan|divisi/i.test(role_title))
        ) {
          return;
        }

        extractedRows.push({
          rowNumber,
          name,
          nim,
          role_title,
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
        "Tidak ditemukan baris anggota panitia di dalam file yang diunggah.",
        "NO_ROWS_FOUND",
      );
    }

    if (extractedRows.length > 500) {
      throw new ApiError(
        400,
        "Maksimal 500 baris anggota per unggahan Excel.",
        "TOO_MANY_ROWS",
      );
    }

    const { data: existingRows, error: rosterErr } = await admin
      .from("project_roster")
      .select("nim")
      .eq("project_id", project.id);

    if (rosterErr) {
      throwMappedDbError(rosterErr, {
        defaultMessage: "Gagal memeriksa NIM roster yang sudah terdaftar",
      });
    }

    const existingNimLowerSet = new Set<string>();
    for (const row of (existingRows ?? []) as Array<{ nim: string | null }>) {
      if (row.nim && row.nim.trim().length > 0) {
        existingNimLowerSet.add(row.nim.trim().toLowerCase());
      }
    }

    const validation = validateRosterImportBatch(extractedRows, existingNimLowerSet);

    return apiOk({
      rows: extractedRows,
      validation,
    });
  } catch (error) {
    return apiError(error);
  }
}
