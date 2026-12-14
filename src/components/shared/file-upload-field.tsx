"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import {
  CLIENT_CATEGORY_ALLOWED_MIMES,
  type ClientUploadCategory,
  fetchPrivateDownloadUrl,
  inferClientMimeType,
  isClientPrivateCategory,
  MAX_COMPRESSED_IMAGE_BYTES,
  resolveClientPublicAssetUrl,
  uploadAssetToR2,
  validateRawUploadFile,
  type UploadedAssetResult,
} from "@/lib/client/image-upload";
import { AvatarCropModal } from "@/components/shared/avatar-crop-modal";

export interface FileUploadFieldProps {
  category: ClientUploadCategory;
  entityId: string;
  value?: string | null;
  previewUrl?: string | null;
  onUploaded: (result: UploadedAssetResult) => void;
  onClear?: () => void;
  accept?: string;
  label: string;
  helperText?: string;
  preserveSharpness?: boolean;
  isPrivate?: boolean;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  className?: string;
}

type UploadStage = "idle" | "compressing" | "uploading";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getDefaultAccept(category: ClientUploadCategory): string {
  return CLIENT_CATEGORY_ALLOWED_MIMES[category].join(",");
}

function extractFileLabel(value: string): string {
  const clean = value.split("?")[0] ?? value;
  const parts = clean.split("/");
  return parts[parts.length - 1] || value;
}

function isPdfAsset(
  mimeType: string | null,
  value: string | null | undefined,
): boolean {
  if (mimeType === "application/pdf") return true;
  if (!value) return false;
  return value.split("?")[0].toLowerCase().endsWith(".pdf");
}

export function FileUploadField({
  category,
  entityId,
  value,
  previewUrl,
  onUploaded,
  onClear,
  accept,
  label,
  helperText = "Maks. 5 MB • Foto otomatis dikompres ≤ 1 MB",
  preserveSharpness,
  isPrivate,
  disabled = false,
  required = false,
  id,
  className = "",
}: FileUploadFieldProps) {
  const generatedId = useId();
  const inputId = id ?? `file-upload-${generatedId}`;
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [stage, setStage] = useState<UploadStage>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastUploaded, setLastUploaded] = useState<UploadedAssetResult | null>(
    null,
  );
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const lastUploadedKeyRef = useRef<string | null>(null);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [proxyFallbackUrl, setProxyFallbackUrl] = useState<string | null>(null);
  const [openingPrivateFile, setOpeningPrivateFile] = useState(false);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);

  const effectivePrivate = isPrivate ?? isClientPrivateCategory(category);
  const effectivePreserveSharpness =
    preserveSharpness ??
    (category === "event_qris" || category === "medpart_qris");
  const effectiveAccept = accept ?? getDefaultAccept(category);

  const isControlled = value !== undefined;
  const normalizedControlledValue = isControlled ? value || null : null;

  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  useEffect(() => {
    setImageLoadFailed(false);
    setProxyFallbackUrl(null);
  }, [value, previewUrl]);

  useEffect(() => {
    if (!isControlled) return;
    if (normalizedControlledValue !== lastUploadedKeyRef.current) {
      lastUploadedKeyRef.current = null;
      setLastUploaded(null);
      setLocalPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  }, [isControlled, normalizedControlledValue]);

  const activeObjectKey = isControlled
    ? normalizedControlledValue
    : (lastUploaded?.objectKey ?? null);
  const matchesLastUploaded =
    activeObjectKey !== null && activeObjectKey === lastUploaded?.objectKey;
  const effectiveLastUploaded = matchesLastUploaded ? lastUploaded : null;
  const effectiveLocalPreviewUrl = matchesLastUploaded ? localPreviewUrl : null;
  const isPdf = isPdfAsset(
    effectiveLastUploaded?.mimeType ?? null,
    activeObjectKey,
  );
  const resolvedPublicUrl = effectivePrivate
    ? null
    : (effectiveLocalPreviewUrl ??
      proxyFallbackUrl ??
      resolveClientPublicAssetUrl(previewUrl) ??
      effectiveLastUploaded?.publicUrl ??
      resolveClientPublicAssetUrl(activeObjectKey));

  const isBusy = stage !== "idle";

  const processUploadFile = async (
    file: File,
    allowedMimes: readonly string[],
  ) => {
    const detectedMime = inferClientMimeType(file);
    const isImageFile = detectedMime.startsWith("image/");
    setStage(
      isImageFile && file.size > MAX_COMPRESSED_IMAGE_BYTES
        ? "compressing"
        : "uploading",
    );

    try {
      const result = await uploadAssetToR2({
        file,
        category,
        entityId,
        preserveSharpness: effectivePreserveSharpness,
        allowedMimes,
        onStageChange: (nextStage) => setStage(nextStage),
      });

      const shouldCreateBlobPreview =
        typeof URL !== "undefined" &&
        typeof URL.createObjectURL === "function" &&
        (effectivePrivate || isImageFile);
      if (shouldCreateBlobPreview) {
        const nextPreview = URL.createObjectURL(file);
        setLocalPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextPreview;
        });
      } else {
        setLocalPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }

      lastUploadedKeyRef.current = result.objectKey;
      setLastUploaded(result);
      onUploaded(result);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat mengunggah file.",
      );
    } finally {
      setStage("idle");
    }
  };

  const getEffectiveAllowedMimes = () => {
    const categoryMimes = CLIENT_CATEGORY_ALLOWED_MIMES[category];
    const customMimes = accept
      ? accept
          .split(",")
          .map((item) => item.trim().toLowerCase())
          .filter((item) => item.includes("/") && !item.endsWith("/*"))
      : [];
    const filtered =
      customMimes.length > 0
        ? customMimes.filter((m) => categoryMimes.includes(m))
        : categoryMimes;
    return filtered.length > 0 ? filtered : categoryMimes;
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setErrorMessage(null);
    setImageLoadFailed(false);

    const allowedMimes = getEffectiveAllowedMimes();
    if (category === "avatar") {
      try {
        validateRawUploadFile(file, allowedMimes);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "File foto profil tidak memenuhi syarat.",
        );
        return;
      }
      setPendingCropFile(file);
      return;
    }

    await processUploadFile(file, allowedMimes);
  };

  const handleOpenPrivateFile = async () => {
    if (!activeObjectKey || openingPrivateFile) return;
    setErrorMessage(null);
    if (effectiveLocalPreviewUrl) {
      window.open(effectiveLocalPreviewUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setOpeningPrivateFile(true);
    try {
      const downloadUrl = await fetchPrivateDownloadUrl(activeObjectKey);
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal membuka file privat.",
      );
    } finally {
      setOpeningPrivateFile(false);
    }
  };

  const handleClear = () => {
    setErrorMessage(null);
    lastUploadedKeyRef.current = null;
    setLastUploaded(null);
    setImageLoadFailed(false);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    onClear?.();
  };

  const triggerFilePicker = () => {
    if (!disabled && !isBusy) {
      inputRef.current?.click();
    }
  };

  return (
    <div className={`space-y-2 ${className}`.trim()}>
      <label
        htmlFor={inputId}
        className="block text-xs font-semibold text-wine-950"
      >
        {label}
        {required && (
          <span className="ml-1 text-[#B83A42]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={effectiveAccept}
        disabled={disabled || isBusy}
        tabIndex={-1}
        onChange={handleFileChange}
        className="sr-only"
      />

      <div className="rounded-2xl border border-[#D8CBC4] bg-[#FCF8F6] p-3.5 transition-colors">
        {isBusy ? (
          <div
            aria-live="polite"
            className="flex min-h-[56px] items-center gap-3 text-xs text-wine-950"
          >
            <Loader2
              className="h-4 w-4 shrink-0 text-brand-burgundy motion-safe:animate-spin"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                {stage === "compressing"
                  ? "Mengompres foto agar ≤ 1 MB..."
                  : "Mengunggah ke penyimpanan..."}
              </p>
              <p className="text-[11px] text-neutral-dark">
                Mohon tunggu hingga proses unggah selesai.
              </p>
            </div>
          </div>
        ) : activeObjectKey ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              {effectivePrivate ? (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D8CBC4] bg-white text-brand-burgundy">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
              ) : !isPdf && resolvedPublicUrl && !imageLoadFailed ? (
                <img
                  src={resolvedPublicUrl}
                  alt={`Pratinjau ${label}`}
                  width={64}
                  height={64}
                  onError={() => {
                    if (
                      !proxyFallbackUrl &&
                      activeObjectKey &&
                      !activeObjectKey.startsWith("/") &&
                      !/^https?:\/\//i.test(activeObjectKey)
                    ) {
                      setProxyFallbackUrl(
                        `/api/v1/storage/public?key=${encodeURIComponent(activeObjectKey)}`,
                      );
                      return;
                    }
                    setImageLoadFailed(true);
                  }}
                  className="h-16 w-16 shrink-0 rounded-xl border border-[#D8CBC4] bg-white object-cover object-center"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D8CBC4] bg-white text-brand-burgundy">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-xs font-semibold text-wine-950">
                  {effectiveLastUploaded?.fileName ??
                    extractFileLabel(activeObjectKey)}
                </p>
                <p className="text-[11px] text-neutral-dark">
                  {effectivePrivate
                    ? "Tersimpan aman di brankas privat"
                    : "Tersimpan di media publik"}
                  {effectiveLastUploaded
                    ? ` • ${formatFileSize(effectiveLastUploaded.sizeBytes)}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {effectivePrivate ? (
                <button
                  type="button"
                  onClick={handleOpenPrivateFile}
                  disabled={openingPrivateFile}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-brand-burgundy/40 bg-white px-3.5 py-2 text-xs font-semibold text-brand-burgundy transition-colors hover:bg-brand-burgundy hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {openingPrivateFile ? (
                    <Loader2
                      className="h-3.5 w-3.5 motion-safe:animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {openingPrivateFile ? "Membuka..." : "Lihat File Privat"}
                  </span>
                </button>
              ) : (
                isPdf &&
                resolvedPublicUrl && (
                  <a
                    href={resolvedPublicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-[#CBBAB2] bg-white px-3.5 py-2 text-xs font-semibold text-wine-950 transition-colors hover:bg-[#F5EFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:ring-offset-2"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Buka Dokumen</span>
                  </a>
                )
              )}

              <button
                type="button"
                onClick={triggerFilePicker}
                disabled={disabled}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-[#CBBAB2] bg-white px-3.5 py-2 text-xs font-semibold text-wine-950 transition-colors hover:bg-[#F5EFEA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ganti File</span>
              </button>

              {onClear && (
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={disabled}
                  aria-label={`Hapus ${label}`}
                  className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-[#CBBAB2] bg-white px-3 py-2 text-xs font-semibold text-[#8F242B] transition-colors hover:bg-[#FCEBED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D8CBC4] bg-white text-brand-burgundy">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-wine-950">
                  Belum ada file diunggah
                </p>
                <p className="text-[11px] text-neutral-dark">{helperText}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={triggerFilePicker}
              disabled={disabled}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-brand-burgundy px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-darkWine focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-burgundy focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pilih File</span>
            </button>
          </div>
        )}
      </div>

      {activeObjectKey && (
        <p className="text-[11px] text-neutral-dark">{helperText}</p>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#B83A42]/35 bg-[#FCEBED] px-3 py-2.5 text-xs text-[#8F242B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <AvatarCropModal
        file={pendingCropFile}
        onCancel={() => setPendingCropFile(null)}
        onConfirm={(croppedFile) => {
          setPendingCropFile(null);
          void processUploadFile(croppedFile, getEffectiveAllowedMimes());
        }}
      />
    </div>
  );
}
