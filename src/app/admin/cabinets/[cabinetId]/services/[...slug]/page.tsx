"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AchievementsPage from "@/app/organization/cms/achievements/page";
import AchievementFormPage from "@/app/organization/cms/achievements/form/page";
import MedpartPage from "@/app/organization/cms/medpart/page";
import MedpartPackagesPage from "@/app/organization/cms/medpart/packages/page";
import MedpartPublicationPage from "@/app/organization/cms/medpart/publication/page";
import MedpartVerificationDetailPage from "@/app/organization/cms/medpart/[submissionId]/page";
import ArticlesPage from "@/app/organization/cms/articles/page";
import ArticleFormPage from "@/app/organization/cms/articles/form/page";
import FeedbackPage from "@/app/organization/cms/feedback/page";
import FeedbackDetailTriagePage from "@/app/organization/cms/feedback/[feedbackId]/page";
import BusinessesPage from "@/app/organization/directory/businesses/page";
import BusinessDetailVerificationPage from "@/app/organization/directory/businesses/[businessId]/page";
import CompaniesPage from "@/app/organization/directory/companies/page";
import CompanyDetailPage from "@/app/organization/directory/companies/[companyId]/page";
import PartnershipHistoryPage from "@/app/organization/directory/partnership-history/page";
import CadreVerificationPage from "@/app/organization/directory/cadres/verification/page";
import CadreDetailPage from "@/app/organization/directory/cadres/[cadreId]/page";
import { CadreRegistryWorkspace } from "@/components/shared/cadre-registry-workspace";

export default function AdminCabinetSpecialServicePage({
  params,
}: {
  params: Promise<{ cabinetId: string; slug: string[] }>;
}) {
  const { cabinetId, slug } = use(params);
  const [service, sub, third] = slug;

  if (service === "cadres") {
    if (!sub) {
      return <CadreRegistryWorkspace mode="admin" cabinetId={cabinetId} />;
    }
    if (sub === "verification") {
      return <CadreVerificationPage />;
    }
    return <CadreDetailPage params={Promise.resolve({ cadreId: sub })} />;
  }

  if (service === "achievements") {
    if (sub === "form") return <AchievementFormPage />;
    return <AchievementsPage />;
  }

  if (service === "articles") {
    if (sub === "form") return <ArticleFormPage />;
    return <ArticlesPage />;
  }

  if (service === "medpart") {
    if (sub === "packages") return <MedpartPackagesPage />;
    if (sub === "publication") return <MedpartPublicationPage />;
    if (sub && !third) {
      return <MedpartVerificationDetailPage params={Promise.resolve({ submissionId: sub })} />;
    }
    return <MedpartPage />;
  }

  if (service === "feedback") {
    if (sub) {
      return <FeedbackDetailTriagePage params={Promise.resolve({ feedbackId: sub })} />;
    }
    return <FeedbackPage />;
  }

  if (service === "businesses") {
    if (sub) {
      return <BusinessDetailVerificationPage params={Promise.resolve({ businessId: sub })} />;
    }
    return <BusinessesPage />;
  }

  if (service === "companies") {
    if (sub === "history") return <PartnershipHistoryPage />;
    if (sub) {
      return <CompanyDetailPage params={Promise.resolve({ companyId: sub })} />;
    }
    return <CompaniesPage />;
  }

  return (
    <div className="p-8 rounded-3xl bg-white border border-[#E2D7D0] text-center space-y-4">
      <h1 className="font-serif text-xl font-bold text-wine-950">
        Layanan Khusus Tidak Ditemukan
      </h1>
      <Link
        href={`/admin/cabinets/${cabinetId}/modules`}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Distribusi 7 Layanan</span>
      </Link>
    </div>
  );
}
