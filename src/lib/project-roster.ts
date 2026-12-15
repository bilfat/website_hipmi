export interface SortableRosterLike {
  id: string;
  name: string;
  nim?: string | null;
  role_title: string;
  access_level?: string;
}

export interface RosterBatchInputRow {
  rowNumber: number;
  name: string;
  nim: string;
  role_title: string;
}

export type RosterValidationReason =
  | "invalid_name"
  | "invalid_nim"
  | "invalid_role"
  | "in_batch_duplicate"
  | "already_in_roster";

export interface RosterBatchIssue {
  index: number;
  rowNumber: number;
  name: string;
  nim: string;
  role_title: string;
  reason: RosterValidationReason;
  message: string;
  duplicateOfRow?: number;
}

export interface RosterBatchValidationResult {
  valid: boolean;
  totalCount: number;
  validCount: number;
  issueCount: number;
  issues: RosterBatchIssue[];
  cleanEntries: Array<{ name: string; nim: string; role_title: string }>;
}

/**
 * Compute hierarchical rank from highest committee leadership down to general members.
 * Lower numbers appear first in the table.
 */
export function getRosterHierarchyRank(member: SortableRosterLike): number {
  const title = (member.role_title || "").trim().toLowerCase();
  const isManager = member.access_level === "Manager";
  const isWakil = /\bwakil\b|\bwaketupel\b|\bwakadiv\b|\bwakoor\b/.test(title);

  // 1. Pimpinan Utama / Ketua Pelaksana / Project Manager
  if (
    !isWakil &&
    /\bketua\s*pelaksana\b|\bketupel\b|\bketua\s*panitia\b|\bproject\s*manager\b|\bpenanggung\s*jawab\b|\bketua\s*umum\b|\bkakom\b/.test(
      title,
    )
  ) {
    return 10;
  }
  if (/^\s*ketua\s*$/i.test(title)) {
    return 10;
  }

  // 2. Wakil Ketua Pelaksana
  if (isWakil && /\bketua\b|\bketupel\b|\bmanager\b/.test(title)) {
    return 20;
  }

  // 3. Pengelola (Manager) tanpa titel spesifik di bawah
  if (
    isManager &&
    !/\bsekretaris\b|\bbendahara\b|\bkoordinator\b|\bkoor\b|\bkadiv\b|\bstaff\b|\bstaf\b/.test(
      title,
    )
  ) {
    return 15;
  }

  // 4. Sekretaris & Bendahara
  if (/\bsekretaris\b|\bsekum\b|\bsekpel\b/.test(title)) {
    return isWakil ? 32 : 30;
  }
  if (/\bbendahara\b|\bbendum\b|\bkeuangan\b/.test(title)) {
    return isWakil ? 37 : 35;
  }

  // 5. Koordinator / Kepala Divisi / PIC
  if (
    /\bkoordinator\b|\bkoor\b|\bkadiv\b|\bkepala\s*divisi\b|\bketua\s*divisi\b|\bchief\b|\blead\b|\bpic\b/.test(
      title,
    )
  ) {
    return isWakil ? 45 : 40;
  }

  // 6. Staff / Anggota Divisi
  if (/\bstaff\b|\bstaf\b|\bdivisi\b/.test(title)) {
    return 50;
  }

  // 7. Anggota Umum & lainnya
  if (isManager) {
    return 25;
  }
  return 60;
}

export function sortProjectRosterByHierarchy<T extends SortableRosterLike>(
  members: readonly T[],
): T[] {
  return [...members].sort((a, b) => {
    const rankDiff = getRosterHierarchyRank(a) - getRosterHierarchyRank(b);
    if (rankDiff !== 0) return rankDiff;
    return (a.name || "").localeCompare(b.name || "", "id", {
      sensitivity: "base",
    });
  });
}

export function getRosterTierLabel(member: SortableRosterLike): string {
  const rank = getRosterHierarchyRank(member);
  if (rank <= 25) return "Pimpinan / Inti";
  if (rank <= 37) return "Sekretaris & Bendahara";
  if (rank <= 45) return "Koordinator Divisi";
  if (rank <= 50) return "Staff Divisi";
  return "Anggota Tim";
}

export function validateRosterImportBatch(
  rows: RosterBatchInputRow[],
  existingNimLowerSet: Set<string>,
): RosterBatchValidationResult {
  const issues: RosterBatchIssue[] = [];
  const cleanEntries: Array<{ name: string; nim: string; role_title: string }> = [];
  const seenInBatch = new Map<string, number>();

  rows.forEach((row, index) => {
    const cleanName = row.name.trim();
    const cleanNim = row.nim.trim();
    const cleanRole = row.role_title.trim();
    const lowerNim = cleanNim.toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 150) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        nim: cleanNim,
        role_title: cleanRole,
        reason: "invalid_name",
        message: "Nama lengkap wajib diisi (minimal 2 karakter).",
      });
      return;
    }

    if (cleanRole.length < 2 || cleanRole.length > 120) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        nim: cleanNim,
        role_title: cleanRole,
        reason: "invalid_role",
        message: "Jabatan / divisi wajib diisi (minimal 2 karakter).",
      });
      return;
    }

    if (
      cleanNim.length < 3 ||
      cleanNim.length > 40 ||
      !/^[A-Za-z0-9._/-]+$/.test(cleanNim)
    ) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        nim: cleanNim,
        role_title: cleanRole,
        reason: "invalid_nim",
        message: "NIM wajib valid (3–40 karakter huruf/angka tanpa spasi).",
      });
      return;
    }

    const firstRow = seenInBatch.get(lowerNim);
    if (firstRow !== undefined) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        nim: cleanNim,
        role_title: cleanRole,
        reason: "in_batch_duplicate",
        message: `NIM duplikat dengan baris #${firstRow} pada data yang diunggah.`,
        duplicateOfRow: firstRow,
      });
      return;
    }

    seenInBatch.set(lowerNim, row.rowNumber);

    if (existingNimLowerSet.has(lowerNim)) {
      issues.push({
        index,
        rowNumber: row.rowNumber,
        name: cleanName,
        nim: cleanNim,
        role_title: cleanRole,
        reason: "already_in_roster",
        message: "NIM ini sudah terdaftar pada roster panitia proker ini.",
      });
      return;
    }

    cleanEntries.push({
      name: cleanName,
      nim: cleanNim,
      role_title: cleanRole,
    });
  });

  return {
    valid: issues.length === 0 && cleanEntries.length > 0,
    totalCount: rows.length,
    validCount: cleanEntries.length,
    issueCount: issues.length,
    issues,
    cleanEntries,
  };
}
