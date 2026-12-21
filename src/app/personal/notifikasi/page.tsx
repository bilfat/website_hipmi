"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppData } from "@/lib/client/app-data";
import { Bell, MailCheck, ExternalLink, Inbox, ArrowLeft } from "lucide-react";

export default function MyNotificationsPage() {
  const router = useRouter();
  const { store, currentUser, markNotificationsRead } = useAppData();

  const userNotifications = currentUser
    ? store.notifications.filter((n) => !n.user_id || n.user_id === currentUser.id)
    : [];

  const [activeFilter, setActiveFilter] = useState<"all" | "unread">("all");

  const filtered = userNotifications.filter((n) => {
    if (activeFilter === "unread") return !n.read;
    return true;
  });

  const unreadCount = userNotifications.filter((n) => !n.read).length;

  const handleMarkAllAsRead = () => {
    void markNotificationsRead();
  };

  const handleMarkSingleAsRead = (notifId: string) => {
    void markNotificationsRead([notifId]);
  };

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/personal/dashboard");
    }
  };

  return (
    <div className="space-y-6 sm:space-y-7 pb-10">
      {/* Back Button */}
      <div>
        <button
          type="button"
          onClick={handleGoBack}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white border border-[#E2D7D0] text-xs font-semibold text-wine-950 hover:border-brand-burgundy/40 hover:text-brand-burgundy transition-colors shadow-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali</span>
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EDE4DF]">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
            Pusat Pemberitahuan
          </span>
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            Notifikasi Saya
          </h1>
          <p className="text-xs text-[#5E524E]">
            Pembaruan terkait tiket, agenda kegiatan, status keanggotaan, dan aktivitas akun Anda.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#E6DCD6] text-xs font-semibold text-wine-950 hover:border-brand-burgundy/40 transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <MailCheck className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Tandai Semua Dibaca</span>
          </button>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setActiveFilter("all")}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-full font-semibold border transition-colors ${
            activeFilter === "all"
              ? "bg-brand-burgundy text-white border-brand-burgundy"
              : "bg-white text-[#5E524E] border-[#E6DCD6] hover:border-brand-burgundy/40"
          }`}
        >
          Semua ({userNotifications.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter("unread")}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-full font-semibold border transition-colors ${
            activeFilter === "unread"
              ? "bg-brand-burgundy text-white border-brand-burgundy"
              : "bg-white text-[#5E524E] border-[#E6DCD6] hover:border-brand-burgundy/40"
          }`}
        >
          Belum Dibaca ({unreadCount})
        </button>
      </div>

      {/* Notifications List */}
      <div className="rounded-xl bg-white border border-[#E6DCD6] divide-y divide-[#EDE4DF] overflow-hidden">
        {filtered.length > 0 ? (
          filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => handleMarkSingleAsRead(item.id)}
              className={`p-3.5 sm:p-4 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                !item.read
                  ? "bg-[#FBF2F4]/55"
                  : "bg-white hover:bg-[#FCF8F6]"
              }`}
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    !item.read
                      ? "bg-brand-burgundy text-white"
                      : "bg-[#FAF6F3] text-[#5E524E] border border-[#E6DCD6]"
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-xs bg-brand-burgundy/10 text-brand-burgundy">
                      {item.category}
                    </span>
                    {!item.read && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-burgundy">
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-burgundy" />
                        Baru
                      </span>
                    )}
                  </div>

                  <strong className="font-serif text-sm sm:text-base text-wine-950 block leading-snug">
                    {item.title}
                  </strong>

                  <p className="text-xs text-[#4A4240] leading-relaxed">{item.message}</p>

                  <span className="text-[11px] font-mono text-[#5E524E] block pt-0.5">
                    {new Date(item.created_at).toLocaleString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    })}
                  </span>
                </div>
              </div>

              {item.source_route && (
                <div className="shrink-0 self-start sm:self-center">
                    <Link
                      href={item.source_route}
                      onClick={(e) => e.stopPropagation()}
                      className="min-h-[40px] px-4 py-2 rounded-full border border-[#E2D7D0] bg-[#FAF6F3] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                    <span>Buka</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="p-8 rounded-xl bg-white border border-dashed border-[#E6DCD6] text-center space-y-2.5">
            <Inbox className="w-10 h-10 text-neutral-300 mx-auto" />
            <p className="text-xs text-neutral-dark">
              {activeFilter === "unread"
                ? "Semua pemberitahuan sudah terbaca."
                : "Belum ada pemberitahuan di kotak masuk Anda."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
