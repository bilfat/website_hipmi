"use client";

import { useState } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch } from "@/lib/client/api";
import { Send, CheckCircle2, Copy, Lock, AlertCircle } from "lucide-react";

export default function PublicFeedbackPage() {

  const [category, setCategory] = useState<"Aspirasi" | "Kritik" | "Saran" | "Pertanyaan">("Saran");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [senderName, setSenderName] = useState("");
  const [senderContact, setSenderContact] = useState("");

  const [receiptCode, setReceiptCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim() || !message.trim()) {
      setErrorMsg("Mohon isi judul dan isi pesan aspirasi Anda.");
      return;
    }

    try {
      const res = await apiFetch<{ feedback: { id: string; receipt_code: string } }>("/api/v1/feedback", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          category,
          title: title.trim(),
          message: message.trim(),
          is_anonymous: !senderName.trim(),
          sender_name: senderName.trim() || undefined,
          sender_contact: senderContact.trim() || undefined,
        },
      });
      setReceiptCode(res.feedback.receipt_code || res.feedback.id.slice(0, 8).toUpperCase());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim masukan.");
    }
  };

  const handleCopy = () => {
    if (receiptCode) {
      navigator.clipboard.writeText(receiptCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <PublicShell>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8 pb-12">
        {!receiptCode ? (
          <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-floating space-y-5 sm:space-y-6">
            <div className="space-y-2.5 sm:space-y-3">
              <span className="inline-block text-[11px] sm:text-xs uppercase font-ui font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
                Saluran Partisipasi Publik
              </span>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950">
                Kotak Suara HIPMI CENTRAL
              </h1>
              <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
                Kirimkan aspirasi, kritik membangun, saran program kerja, atau pertanyaan Anda untuk kepengurusan HIPMI PT Universitas Telkom.
              </p>
            </div>

            {/* Privacy Assurance Banner */}
            <div className="p-4 rounded-xl bg-surface-ivory border border-gold-400/40 text-xs text-neutral-dark flex items-start gap-3">
              <Lock className="w-4 h-4 text-brand-burgundy shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="text-wine-950 block">Privasi &amp; Kerahasiaan Terjamin:</strong>
                <span>
                  Isi masukan Anda bersifat tertutup dan hanya dapat dibaca oleh tim operator dan jajaran pimpinan yang berwenang. Identitas nama dan kontak bersifat opsional.
                </span>
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="p-3.5 rounded-lg bg-status-error-surface border border-status-error/25 text-status-error text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-status-error shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <span id="feedback-cat-label" className="block text-xs font-medium text-neutral-black mb-1.5">
                  Kategori Masukan <span className="text-status-error">*</span>
                </span>
                <div role="group" aria-labelledby="feedback-cat-label" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["Aspirasi", "Kritik", "Saran", "Pertanyaan"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={category === cat}
                      onClick={() => setCategory(cat)}
                      className={`min-h-[44px] py-2.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                        category === cat
                          ? "bg-brand-burgundy text-white border-brand-burgundy shadow-sm"
                          : "bg-surface-ivory text-neutral-dark border-neutral-border hover:bg-gold-50"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="feedback-title" className="block text-xs font-medium text-neutral-black mb-1.5">
                  Pokok Masukan / Judul <span className="text-status-error">*</span>
                </label>
                <input
                  id="feedback-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Usulan kurasi tenant halal pada expo tahunan"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy"
                />
              </div>

              <div>
                <label htmlFor="feedback-message" className="block text-xs font-medium text-neutral-black mb-1.5">
                  Uraian Lengkap Pesan <span className="text-status-error">*</span>
                </label>
                <textarea
                  id="feedback-message"
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tuliskan aspirasi, kritik, atau saran Anda secara santun dan konstruktif..."
                  className="w-full min-h-[104px] px-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-neutral-border">
                <div>
                  <label htmlFor="feedback-sender-name" className="block text-xs font-medium text-neutral-black mb-1.5">
                    Nama Anda (Opsional)
                  </label>
                  <input
                    id="feedback-sender-name"
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Kosongkan bila ingin anonim"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy"
                  />
                </div>

                <div>
                  <label htmlFor="feedback-sender-contact" className="block text-xs font-medium text-neutral-black mb-1.5">
                    Kontak WhatsApp / Email (Opsional)
                  </label>
                  <input
                    id="feedback-sender-contact"
                    type="text"
                    value={senderContact}
                    onChange={(e) => setSenderContact(e.target.value)}
                    placeholder="Diisi jika membutuhkan tindak lanjut balasan"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-surface-ivory/80 border border-neutral-border text-base sm:text-sm text-neutral-black placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] py-3 rounded-lg bg-brand-burgundy hover:bg-brand-dark-wine text-white font-semibold text-xs sm:text-sm shadow-card transition-colors flex items-center justify-center gap-2 mt-4"
              >
                <span>Kirimkan Aspirasi Saya</span>
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        ) : (
          /* Receipt Code View */
          <div role="status" className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-gold-500/50 shadow-modal space-y-6 text-center">
            <div className="w-16 h-16 rounded-full bg-status-success-surface text-status-success flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-wine-950">
                Aspirasi Anda Berhasil Terkirim!
              </h2>
              <p className="text-xs text-neutral-dark max-w-md mx-auto leading-relaxed">
                Terima kasih atas partisipasi aktif Anda dalam memajukan organisasi HIPMI PT Universitas Telkom. Masukan Anda telah masuk ke dalam antrean tinjauan tim sekretariat.
              </p>
            </div>

            {/* Receipt Box */}
            <div className="p-5 sm:p-6 rounded-xl bg-surface-ivory border border-gold-400/50 max-w-md mx-auto space-y-3">
              <span className="text-[11px] font-ui text-neutral-muted uppercase font-bold tracking-widest block">
                Kode Tanda Terima Privat:
              </span>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <span className="font-ui tabular-nums text-2xl sm:text-3xl font-extrabold text-brand-burgundy tracking-wider break-all">
                  {receiptCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Salin Kode"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-gold-50 hover:bg-gold-100 text-brand-burgundy border border-gold-300 transition-colors"
                  title="Salin Kode"
                >
                  {copied ? <CheckCircle2 className="w-4 h-4 text-status-success" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              {copied && <span className="text-[11px] text-emerald-800 font-semibold block">Kode disalin ke clipboard!</span>}
            </div>

            <div className="flex flex-col sm:flex-row justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => {
                  setReceiptCode(null);
                  setTitle("");
                  setMessage("");
                }}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shadow transition-colors"
              >
                Kirim Aspirasi Lain
              </button>

              <Link
                href="/"
                className="min-h-[44px] inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-surface-ivory hover:bg-surface-soft-neutral text-neutral-black border border-neutral-border text-xs font-medium transition-colors"
              >
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
