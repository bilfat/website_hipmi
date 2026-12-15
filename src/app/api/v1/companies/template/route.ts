import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { ApiError, apiError, requireAuth } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canReadSponsors && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses template sponsor ditolak", "FORBIDDEN");
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "HIPMI CENTRAL — Universitas Telkom";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Data_Sponsor");
    sheet.columns = [
      { header: "Kategori", key: "category", width: 22 },
      { header: "Nama Perusahaan", key: "name", width: 32 },
      { header: "Link Sosial Media", key: "social_media_url", width: 32 },
      { header: "Email", key: "email", width: 28 },
      { header: "Nomor WA (Opsional)", key: "whatsapp_number", width: 22 },
      { header: "Alamat", key: "address", width: 36 },
      { header: "Nama PIC (Opsional)", key: "pic_private_name", width: 24 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.height = 28;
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

    sheet.getColumn("E").numFmt = "@";

    sheet.addRow({
      category: "Perbankan & Keuangan",
      name: "PT Bank Mandiri (Persero) Tbk",
      social_media_url: "https://instagram.com/bankmandiri",
      email: "partnership@bankmandiri.co.id",
      whatsapp_number: "081234567890",
      address: "Jl. Asia Afrika No. 118, Bandung",
      pic_private_name: "Budi Santoso",
    });
    sheet.addRow({
      category: "F&B / Kuliner",
      name: "Kopi Kenangan Bandung",
      social_media_url: "https://instagram.com/kopikenangan.id",
      email: "event@kopikenangan.com",
      whatsapp_number: "",
      address: "Jl. Buah Batu No. 45, Bandung",
      pic_private_name: "",
    });

    const guide = workbook.addWorksheet("Petunjuk");
    guide.columns = [
      { header: "Panduan Import Database Sponsor & Mitra", key: "info", width: 92 },
    ];
    guide.getRow(1).font = { bold: true, color: { argb: "FF5A1722" }, size: 12 };
    guide.addRow({
      info: "1. Isi data perusahaan pada sheet 'Data_Sponsor' mulai baris ke-2 (hapus/timpa 2 baris contoh terlebih dahulu).",
    });
    guide.addRow({
      info: "2. Kolom 'Kategori' bersifat bebas (misal: Perbankan, F&B, Teknologi, Fashion, Media Kampus) dan otomatis jadi pilihan filter.",
    });
    guide.addRow({
      info: "3. Kolom 'Nomor WA' dan 'Nama PIC' bersifat opsional dan boleh dikosongkan.",
    });
    guide.addRow({
      info: "4. Sistem otomatis mendeteksi duplikat berdasarkan 'Nama Perusahaan' sebelum data disimpan ke database.",
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="Template-Import-Sponsor-HIPMI.xlsx"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
