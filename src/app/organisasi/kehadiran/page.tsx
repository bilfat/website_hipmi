"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppData } from "@/lib/client/app-data";

export default function KehadiranAliasPage() {
  const router = useRouter();
  const { store, isLoading } = useAppData();

  useEffect(() => {
    if (isLoading) return;
    const firstEvent = store.events[0];
    if (firstEvent) {
      router.replace(`/organization/events/${firstEvent.id}/check-in`);
    } else {
      router.replace("/organization/events");
    }
  }, [isLoading, store.events, router]);

  return (
    <div className="p-10 text-center text-xs text-neutral-dark">
      Mengarahkan ke Desk Kehadiran &amp; Check-in Event...
    </div>
  );
}
