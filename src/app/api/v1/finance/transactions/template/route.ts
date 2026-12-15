import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { ApiError, apiError, requireAuth } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses template keuangan ditolak", "FORBIDDEN");
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "HIPMI CENTRAL — Universitas Telkom";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Template_Keuangan");
    sheet.columns = [
      { header: "Nama Kegiatan", key: "activity_name", width: 28 },
      { header: "Jenis", key: "type", width: 16 },
      { header: "Kategori Transfer", key: "transfer_kind", width: 22 },
      { header: "Tujuan / Sumber", key: "target", width: 28 },
      { header: "Tanggal (YYYY-MM-DD)", key: "tx_date", width: 20 },
      { header: "Nominal", key: "amount", width: 16 },
      { header: "Keterangan", key: "description", width: 32 },
      { header: "Link Bukti", key: "proof_link", width: 34 },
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

    const examples = [
      [
        "Seminar Kewirausahaan",
        "Pemasukan",
        "Terima dari Bendum",
        "Kas Kabinet (Bendum)",
        "2026-12-15",
        1500000,
        "Dana operasional awal acara (hapus baris contoh ini)",
        "https://drive.google.com/file/d/contoh-bukti-tf",
      ],
      [
        "Seminar Kewirausahaan",
        "Pengeluaran",
        "Umum",
        "Sewa Sound & Dokumentasi",
        "2026-12-16",
        750000,
        "Pembayaran vendor audio",
        "https://drive.google.com/file/d/contoh-kwitansi",
      ],
      [
        "Seminar Kewirausahaan",
        "Pengeluaran",
        "Setor ke Bendum",
        "Kas Kabinet (Bendum)",
        "2026-12-20",
        250000,
        "Pengembalian sisa dana ke Bendum",
        "https://drive.google.com/file/d/contoh-setor",
      ],
    ];

    for (const rowVals of examples) {
      const r = sheet.addRow(rowVals);
      r.eachCell((cell) => {
        cell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF6B6260" } };
      });
    }

    const guide = workbook.addWorksheet("Petunjuk");
    guide.columns = [
      { header: "Kolom", key: "col", width: 24 },
      { header: "Aturan Pengisian & Pengecekan Sistem", key: "rule", width: 72 },
    ];
    guide.getRow(1).font = { bold: true };
    guide.addRows([
      ["Nama Kegiatan", "Wajib diisi (misal: Rapat Pleno, Seminar Nasional). Baris akan dikelompokkan per kegiatan."],
      ["Jenis", "Isi tepat dengan 'Pemasukan' atau 'Pengeluaran'."],
      ["Kategori Transfer", "Isi 'Umum' (kas internal), 'Terima dari Bendum' (harus Pemasukan), atau 'Setor ke Bendum' (harus Pengeluaran)."],
      ["Tujuan / Sumber", "Jelaskan bayar untuk apa atau pemasukan dari mana (contoh: Sponsor A, Konsumsi Rapat)."],
      ["Tanggal (YYYY-MM-DD)", "Format tanggal YYYY-MM-DD (misal 2026-12-15) atau sel tanggal Excel."],
      ["Nominal", "Angka bulat positif tanpa huruf (contoh: 500000)."],
      ["Keterangan", "Catatan tambahan rincian transaksi."],
      ["Link Bukti", "Tautan Google Drive / URL foto struk atau bukti transfer."],
    ]);

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="Template-Keuangan-Unit-HIPMI.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
