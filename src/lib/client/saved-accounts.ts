export const SAVED_ACCOUNTS_STORAGE_KEY = "hipmi_saved_login_accounts_v1";
const MAX_SAVED_ACCOUNTS = 8;

export interface SavedDeviceAccount {
  email: string;
  name: string;
  avatarUrl?: string | null;
  roleLabel: string;
  lastLoginAt: string;
}

export function deriveLoginRoleLabel(
  perms?: { isSystemAdmin?: boolean; orgRoleProfile?: string } | null,
  profile?: { is_system_admin?: boolean } | null,
): string {
  if (perms?.isSystemAdmin || profile?.is_system_admin) return "Admin Sistem";
  switch (perms?.orgRoleProfile) {
    case "top_management":
      return "Top Management";
    case "sekum":
      return "Sekretaris Umum";
    case "bendum":
      return "Bendahara Umum";
    case "kabid":
      return "Kepala Bidang";
    case "kakom":
      return "Kepala Kompartemen";
    case "staff":
      return "Staff Kompartemen";
    case "project_manager":
      return "Pengelola Proker";
    default:
      return "Kader / Mahasiswa";
  }
}

function getSafeStorage(storage?: Pick<Storage, "getItem" | "setItem">): Pick<Storage, "getItem" | "setItem"> | null {
  if (storage) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readSavedAccounts(
  storage?: Pick<Storage, "getItem" | "setItem">,
): SavedDeviceAccount[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(SAVED_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned: SavedDeviceAccount[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const email =
        typeof (item as Record<string, unknown>).email === "string"
          ? ((item as Record<string, unknown>).email as string).trim().toLowerCase()
          : "";
      if (!email || !email.includes("@") || seen.has(email)) continue;
      seen.add(email);
      const rawName = (item as Record<string, unknown>).name;
      const rawRole = (item as Record<string, unknown>).roleLabel;
      const rawAvatar = (item as Record<string, unknown>).avatarUrl;
      const rawLast = (item as Record<string, unknown>).lastLoginAt;
      cleaned.push({
        email,
        name: typeof rawName === "string" && rawName.trim() ? rawName.trim() : email,
        avatarUrl: typeof rawAvatar === "string" && rawAvatar.trim() ? rawAvatar.trim() : null,
        roleLabel:
          typeof rawRole === "string" && rawRole.trim()
            ? rawRole.trim()
            : "Kader / Mahasiswa",
        lastLoginAt:
          typeof rawLast === "string" && rawLast ? rawLast : new Date(0).toISOString(),
      });
    }
    return cleaned
      .sort((a, b) => b.lastLoginAt.localeCompare(a.lastLoginAt))
      .slice(0, MAX_SAVED_ACCOUNTS);
  } catch {
    return [];
  }
}

export function saveLoggedInAccount(
  entry: Omit<SavedDeviceAccount, "lastLoginAt"> & { lastLoginAt?: string },
  storage?: Pick<Storage, "getItem" | "setItem">,
): SavedDeviceAccount[] {
  const email = entry.email.trim().toLowerCase();
  if (!email || !email.includes("@")) return readSavedAccounts(storage);

  const existing = readSavedAccounts(storage).filter((acc) => acc.email !== email);
  const nextItem: SavedDeviceAccount = {
    email,
    name: entry.name.trim() || email,
    avatarUrl: entry.avatarUrl?.trim() || null,
    roleLabel: entry.roleLabel.trim() || "Kader / Mahasiswa",
    lastLoginAt: entry.lastLoginAt || new Date().toISOString(),
  };
  const nextList = [nextItem, ...existing].slice(0, MAX_SAVED_ACCOUNTS);

  const store = getSafeStorage(storage);
  if (store) {
    try {
      store.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore quota / private mode failures gracefully
    }
  }
  return nextList;
}

export function removeSavedAccount(
  email: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): SavedDeviceAccount[] {
  const normalized = email.trim().toLowerCase();
  const nextList = readSavedAccounts(storage).filter(
    (acc) => acc.email !== normalized,
  );
  const store = getSafeStorage(storage);
  if (store) {
    try {
      store.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage write errors
    }
  }
  return nextList;
}
