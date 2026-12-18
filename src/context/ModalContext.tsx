"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AuthModal } from "@/components/modals/AuthModal";
import { ProfileModal } from "@/components/modals/ProfileModal";
import { DepositModal } from "@/components/modals/DepositModal";
import { WithdrawModal } from "@/components/modals/WithdrawModal";

type ActiveModal = null | "login" | "register" | "profile" | "deposit" | "withdraw";

interface ModalContextValue {
  activeModal: ActiveModal;
  openAuthModal: (mode?: "login" | "register") => void;
  openProfileModal: () => void;
  openDepositModal: () => void;
  openWithdrawModal: () => void;
  closeModals: () => void;
}

const ModalContext = createContext<ModalContextValue | null>(null);

export function ModalProvider({ children }: { children: React.ReactNode }) {
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const openAuthModal = useCallback((mode: "login" | "register" = "login") => {
    setActiveModal(mode);
  }, []);

  const openProfileModal = useCallback(() => {
    setActiveModal("profile");
  }, []);

  const openDepositModal = useCallback(() => {
    setActiveModal("deposit");
  }, []);

  const openWithdrawModal = useCallback(() => {
    setActiveModal("withdraw");
  }, []);

  const closeModals = useCallback(() => {
    setActiveModal(null);
  }, []);

  return (
    <ModalContext.Provider
      value={{
        activeModal,
        openAuthModal,
        openProfileModal,
        openDepositModal,
        openWithdrawModal,
        closeModals,
      }}
    >
      {children}
      <AuthModal
        open={activeModal === "login" || activeModal === "register"}
        mode={activeModal === "register" ? "register" : "login"}
        onSwitchMode={(m) => setActiveModal(m)}
        onClose={closeModals}
      />
      <ProfileModal open={activeModal === "profile"} onClose={closeModals} />
      <DepositModal open={activeModal === "deposit"} onClose={closeModals} />
      <WithdrawModal open={activeModal === "withdraw"} onClose={closeModals} />
    </ModalContext.Provider>
  );
}

export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error("useModal must be used inside ModalProvider");
  return ctx;
}
