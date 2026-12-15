import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { apiError, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import {
  assertCanReadProject,
  fetchProjectOrThrow,
} from "@/lib/server/workspace-domain";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;

    const admin = createSupabaseAdminClient();
    const project = await fetchProjectOrThrow(admin, id);
    assertCanReadProject(auth.perms, project);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "HIPMI CENTRAL — Universitas Telkom";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Roster_Panitia");
    sheet.columns = [
      { header: "Nama Lengkap", key: "name", width: 32 },
      { header: "NIM", key: "nim", width: 22 },
      { header: "Jabatan / Divisi", key: "role_title", width: 30 },
    ];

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

    // Force text format (@) for NIM column B so Excel never turns NIMs into scientific notation
    sheet.getColumn("B").numFmt = "@";

    const sampleRows = [
      { name: "Naufal Ramadhan", nim: "1301220001", role_title: "Ketua Pelaksana" },
      { name: "Alya Putri", nim: "1301220002", role_title: "Staff Acara" },
    ];
    for (const item of sampleRows) {
      const row = sheet.addRow(item);
      row.getCell(2).numFmt = "@";
      row.getCell(2).font = { name: "Consolas", size: 11, color: { argb: "FF3B3331" } };
    }

    const guide = workbook.addWorksheet("Petunjuk");
    guide.columns = [{ header: "Panduan Import Roster Panitia Proker", key: "info", width: 90 }];
    const gHeader = guide.getRow(1);
    gHeader.font = { bold: true, color: { argb: "FF5A1722" }, size: 12 };
    guide.addRow({
      info: "1. Isi daftar panitia pada sheet 'Roster_Panitia' (Kolom A: Nama Lengkap, Kolom B: NIM, Kolom C: Jabatan / Divisi).",
    });
    guide.addRow({
      info: "2. Hapus atau timpa 2 baris contoh (Naufal Ramadhan & Alya Putri) sebelum mengunggah.",
    });
    guide.addRow({
      info: "3. Sistem otomatis mengecek NIM ganda (baik di dalam file Excel maupun yang sudah terdaftar di roster proker ini).",
    });
    guide.addRow({
      info: "4. Urutan tampilan tabel roster otomatis disusun dari jabatan tertinggi (Ketua Pelaksana, Sekretaris, Bendahara, Koordinator, Staff, Anggota).",
    });

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="Template-Roster-Panitia-HIPMI.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
