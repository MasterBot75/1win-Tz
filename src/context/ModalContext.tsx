"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AuthModal } from "@/components/modals/AuthModal";
import { ProfileModal } from "@/components/modals/ProfileModal";
import { DepositModal } from "@/components/modals/DepositModal";
import { WithdrawModal } from "@/components/modals/WithdrawModal";
import { TransactionHistoryModal } from "@/components/modals/TransactionHistoryModal";
import { BonusCodeModal } from "@/components/modals/BonusCodeModal";
import { NotificationsModal } from "@/components/modals/NotificationsModal";
import { SupportChatModal } from "@/components/modals/SupportChatModal";

type ActiveModal =
  | null
  | "login"
  | "register"
  | "profile"
  | "deposit"
  | "withdraw"
  | "transactions"
  | "bonus_code"
  | "notifications"
  | "support";

interface ModalContextValue {
  activeModal: ActiveModal;
  openAuthModal: (mode?: "login" | "register") => void;
  openProfileModal: () => void;
  openDepositModal: () => void;
  openWithdrawModal: () => void;
  openTransactionsModal: () => void;
  openBonusCodeModal: () => void;
  openNotificationsModal: () => void;
  openSupportModal: () => void;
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

  const openTransactionsModal = useCallback(() => {
    setActiveModal("transactions");
  }, []);

  const openBonusCodeModal = useCallback(() => {
    setActiveModal("bonus_code");
  }, []);

  const openNotificationsModal = useCallback(() => {
    setActiveModal("notifications");
  }, []);

  const openSupportModal = useCallback(() => {
    setActiveModal("support");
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
        openTransactionsModal,
        openBonusCodeModal,
        openNotificationsModal,
        openSupportModal,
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
      <TransactionHistoryModal
        open={activeModal === "transactions"}
        onClose={closeModals}
      />
      <BonusCodeModal
        open={activeModal === "bonus_code"}
        onBack={() => setActiveModal("profile")}
        onClose={closeModals}
      />
      <NotificationsModal
        open={activeModal === "notifications"}
        onClose={closeModals}
      />
      <SupportChatModal open={activeModal === "support"} onClose={closeModals} />
    </ModalContext.Provider>
  );
}

export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error("useModal must be used inside ModalProvider");
  return ctx;
}
