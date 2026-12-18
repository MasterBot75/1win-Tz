"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { RegistrationForm } from "@/components/auth/RegistrationForm";

export default function RegisterPage() {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-[420px] py-4">
      <div className="rounded-2xl border border-white/10 bg-[#0B2331] p-6 shadow-2xl">
        <div className="mb-4 flex justify-center">
          <BrandLogo variant="horizontal-dark" className="h-10" />
        </div>
        <RegistrationForm
          onSuccess={() => router.push("/profile")}
          onSwitchToLogin={() => router.push("/auth/login")}
        />
      </div>
    </div>
  );
}
