"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCompanyInfo } from "@/components/providers/CompanyInfoProvider";
import { STORE_LEGAL_INFO_INCOMPLETE_MESSAGE } from "@/lib/api/companyService";
import type { CartItem, CouponData } from "@/lib/CartContext";
import {
  buildCheckoutCorePayload,
  buildCheckoutLegalPreviewPayload,
  type CheckoutFormFields,
} from "../utils/checkoutPayload";

interface UseCheckoutLegalConsentOptions {
  items: CartItem[];
  form: CheckoutFormFields;
  coupon: CouponData | null;
  onClearLegalConsentError?: () => void;
}

export function useCheckoutLegalConsent({
  items,
  form,
  coupon,
  onClearLegalConsentError,
}: UseCheckoutLegalConsentOptions) {
  const { company, refreshCompanyInfo } = useCompanyInfo();

  const [legalAccepted, setLegalAccepted] = useState(false);
  const [legalResetNotice, setLegalResetNotice] = useState(false);
  const [previewLegalVersion, setPreviewLegalVersion] = useState("");
  const [storeOrdersBlockedMessage, setStoreOrdersBlockedMessage] = useState<
    string | null
  >(null);

  const hasAttemptedCompanyRefreshRef = useRef(false);
  const [acceptedPayloadKey, setAcceptedPayloadKey] = useState<string | null>(
    null,
  );

  const effectiveLegalVersion = previewLegalVersion || company.legalVersion;
  const isStoreOrdersBlocked =
    !company.isComplete || Boolean(storeOrdersBlockedMessage);
  const storeOrdersBlockedNotice =
    storeOrdersBlockedMessage ||
    (!company.isComplete ? STORE_LEGAL_INFO_INCOMPLETE_MESSAGE : null);

  const checkoutCorePayloadKey = useMemo(
    () => JSON.stringify(buildCheckoutCorePayload({ items, form, coupon })),
    [coupon, form, items],
  );
  const legalPreviewPayload = useMemo(
    () => buildCheckoutLegalPreviewPayload({ items, form, coupon }),
    [coupon, form, items],
  );

  useEffect(() => {
    if (
      (!company.legalVersion || !company.isComplete) &&
      !hasAttemptedCompanyRefreshRef.current
    ) {
      hasAttemptedCompanyRefreshRef.current = true;
      void refreshCompanyInfo();
    }
  }, [company.isComplete, company.legalVersion, refreshCompanyInfo]);

  // Sepet/adres değişince onay geçersizleşir: render sırasında türetilmiş state
  // ayarlaması (React'in önerdiği kalıp), effect içinde senkron setState yerine.
  if (
    legalAccepted &&
    acceptedPayloadKey !== null &&
    acceptedPayloadKey !== checkoutCorePayloadKey
  ) {
    setLegalAccepted(false);
    setLegalResetNotice(true);
    setAcceptedPayloadKey(null);
  }

  const handleLegalAcceptedChange = useCallback(
    (checked: boolean) => {
      setLegalAccepted(checked);
      if (checked) {
        setAcceptedPayloadKey(checkoutCorePayloadKey);
        setLegalResetNotice(false);
        onClearLegalConsentError?.();
      } else {
        setAcceptedPayloadKey(null);
      }
    },
    [checkoutCorePayloadKey, onClearLegalConsentError],
  );

  const handleStoreOrdersBlocked = useCallback(
    (message: string) => {
      setStoreOrdersBlockedMessage(
        message || STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
      );
      void refreshCompanyInfo();
    },
    [refreshCompanyInfo],
  );

  const handleLegalVersionChanged = useCallback(() => {
    setLegalAccepted(false);
    setLegalResetNotice(false);
    setAcceptedPayloadKey(null);
    setPreviewLegalVersion("");
  }, []);

  return {
    legalAccepted,
    legalResetNotice,
    effectiveLegalVersion,
    isStoreOrdersBlocked,
    storeOrdersBlockedNotice,
    legalPreviewPayload,
    setPreviewLegalVersion,
    refreshCompanyInfo,
    handleLegalAcceptedChange,
    handleStoreOrdersBlocked,
    handleLegalVersionChanged,
  };
}
