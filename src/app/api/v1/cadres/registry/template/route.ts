import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { requireCadreVerifier } from "@/lib/server/admin-domain";
import { apiError, requireAuth } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "HIPMI CENTRAL — Universitas Telkom";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Daftar_NIM");
    sheet.columns = [
      { header: "NIM", key: "nim", width: 28 },
    ];

    // Style header row with HIPMI Burgundy + Gold
    const headerRow = sheet.getRow(1);
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF5A1722" },
      };
      cell.font = {
        name: "Calibri",
        size: 11,
        bold: true,
        color: { argb: "FFFFFFFF" },
      };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = {
        bottom: { style: "medium", color: { argb: "FFE8B577" } },
      };
    });

    // Force text format (@) for column A so Excel never converts long NIMs to scientific notation
    sheet.getColumn("A").numFmt = "@";

    // Add 2 sample rows (styled subtly)
    const sample1 = sheet.addRow({ nim: "1301220001" });
    const sample2 = sheet.addRow({ nim: "1301220002" });
    [sample1, sample2].forEach((row) => {
      row.getCell(1).numFmt = "@";
      row.getCell(1).font = { name: "Consolas", size: 11, color: { argb: "FF3B3331" } };
    });

    // Instruction sheet
    const guide = workbook.addWorksheet("Petunjuk");
    guide.columns = [{ header: "Panduan Import Database Kader (NIM)", key: "info", width: 85 }];
    const gHeader = guide.getRow(1);
    gHeader.font = { bold: true, color: { argb: "FF5A1722" }, size: 12 };
    guide.addRow({
      info: "1. Isi daftar NIM kader resmi pada sheet 'Daftar_NIM' di kolom A (dimulai dari baris ke-2).",
    });
    guide.addRow({
      info: "2. Hapus atau timpa 2 baris contoh (1301220001 dan 1301220002) sebelum mengunggah.",
    });
    guide.addRow({
      info: "3. Cukup isi NIM saja — Nama, Program Studi, Angkatan, dan e-KTA otomatis terhubung dengan akun mahasiswa.",
    });
    guide.addRow({
      info: "4. Sistem otomatis mendeteksi NIM duplikat (baik di dalam file maupun yang sudah ada di database) sebelum disimpan.",
    });

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="Template-Import-NIM-Kader-HIPMI.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
