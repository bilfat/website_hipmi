import { describe, expect, it } from "vitest";
import {
  deriveLoginRoleLabel,
  readSavedAccounts,
  removeSavedAccount,
  SAVED_ACCOUNTS_STORAGE_KEY,
  saveLoggedInAccount,
} from "@/lib/client/saved-accounts";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("saved-accounts local helper", () => {
  it("saves, deduplicates case-insensitively, and caps at 8 recent accounts", () => {
    const store = createMemoryStorage();
    for (let i = 1; i <= 10; i++) {
      saveLoggedInAccount(
        {
          email: `User${i}@hipmi.test`,
          name: `User ${i}`,
          roleLabel: "Kepala Kompartemen",
          lastLoginAt: `2026-12-${String(i).padStart(2, "0")}T10:00:00.000Z`,
        },
        store,
      );
    }
    const list = readSavedAccounts(store);
    expect(list).toHaveLength(8);
    expect(list[0].email).toBe("user10@hipmi.test");

    // Re-logging user2 moves it to top without duplicate
    saveLoggedInAccount(
      {
        email: "USER2@hipmi.test",
        name: "User 2 Updated",
        roleLabel: "Sekretaris Umum",
        lastLoginAt: "2026-12-22T12:00:00.000Z",
      },
      store,
    );
    const updated = readSavedAccounts(store);
    expect(updated[0].email).toBe("user2@hipmi.test");
    expect(updated[0].name).toBe("User 2 Updated");
    expect(updated.filter((a) => a.email === "user2@hipmi.test")).toHaveLength(1);
  });

  it("removes a saved account cleanly and handles corrupt storage", () => {
    const corrupt = createMemoryStorage({
      [SAVED_ACCOUNTS_STORAGE_KEY]: "{not-valid-json",
    });
    expect(readSavedAccounts(corrupt)).toEqual([]);

    const store = createMemoryStorage();
    saveLoggedInAccount(
      { email: "a@hipmi.test", name: "Akun A", roleLabel: "Admin Sistem" },
      store,
    );
    saveLoggedInAccount(
      { email: "b@hipmi.test", name: "Akun B", roleLabel: "Kepala Bidang" },
      store,
    );
    const afterDelete = removeSavedAccount("A@HIPMI.TEST", store);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].email).toBe("b@hipmi.test");
  });

  it("derives readable role labels cleanly", () => {
    expect(deriveLoginRoleLabel({ isSystemAdmin: true })).toBe("Admin Sistem");
    expect(deriveLoginRoleLabel({ orgRoleProfile: "kakom" })).toBe("Kepala Kompartemen");
    expect(deriveLoginRoleLabel({ orgRoleProfile: "none" })).toBe("Kader / Mahasiswa");
  });
});
