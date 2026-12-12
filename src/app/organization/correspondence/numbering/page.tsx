"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BrandLoader } from "@/components/ui/brand-loader";

/**
 * Penomoran surat otomatis dihapus dari skema database sesuai keputusan arsitektur.
 * Mengalihkan ke daftar surat masuk Sekretaris Umum.
 */
export default function CorrespondenceNumberingRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/organization/correspondence/requests");
  }, [router]);

  return <BrandLoader message="Mengalihkan ke daftar surat masuk..." />;
}
