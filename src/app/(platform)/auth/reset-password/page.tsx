"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { PasswordRecoveryFlow } from "@/components/auth/PasswordRecoveryFlow";

export default function ResetPasswordPage() {
  const router = useRouter();

  return (
    <div className="mx-auto max-w-[430px] py-4">
      <div className="rounded-2xl border border-white/10 bg-[#0A1E2B] px-5 pt-5 pb-6 shadow-2xl sm:p-6">
        <PasswordRecoveryFlow
          onBack={() => router.push("/auth/login")}
          onClose={() => router.push("/")}
          onSuccessLogin={() => router.push("/auth/login")}
        />
      </div>
    </div>
  );
}
