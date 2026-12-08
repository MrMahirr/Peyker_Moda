"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { storeApi, type AddressResponse, type StoreCustomer } from "@/lib/api";
import type { CustomerAuthStatus } from "@/lib/auth/AuthProvider";
import { isGuestStatus } from "@/lib/auth/guest";
import { redirectToLogin } from "@/lib/auth/navigation";
import {
  readPendingPaymentOrder,
  type PendingPaymentOrderRecord,
} from "@/lib/cart/storage";
import type { CheckoutFormFields } from "../utils/checkoutPayload";
import type { InitialPendingCheckOutcome } from "./usePendingCheckoutOrder";

interface UseCheckoutDataOptions {
  authStatus: CustomerAuthStatus;
  customer: StoreCustomer | null;
  hydrated: boolean;
  cartSignatureRef: RefObject<string>;
  checkStoredPendingOrder: (
    storedPending: PendingPaymentOrderRecord,
    options?: {
      isCancelled?: () => boolean;
      currentCartSignature?: string;
      isGuestOverride?: boolean;
    },
  ) => Promise<InitialPendingCheckOutcome>;
  resetIdempotencyKey: () => void;
  setForm: Dispatch<SetStateAction<CheckoutFormFields>>;
  setValidationErrors: Dispatch<SetStateAction<Record<string, string>>>;
}

export function useCheckoutData({
  authStatus,
  customer,
  hydrated,
  cartSignatureRef,
  checkStoredPendingOrder,
  resetIdempotencyKey,
  setForm,
  setValidationErrors,
}: UseCheckoutDataOptions) {
  const [savedAddresses, setSavedAddresses] = useState<AddressResponse[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | "new">(
    "new",
  );
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const [newAddressTitle, setNewAddressTitle] = useState("Ev");
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [cardPaymentEnabled, setCardPaymentEnabled] = useState(false);

  const customerRef = useRef(customer);
  useEffect(() => {
    customerRef.current = customer;
  }, [customer]);

  const customerId = customer?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    let redirectingToLogin = false;

    if (!hydrated || authStatus === "loading") {
      return () => {
        cancelled = true;
      };
    }

    const loadCheckoutData = async () => {
      const currentIsGuest = isGuestStatus(authStatus);

      try {
        const storedPending = readPendingPaymentOrder();
        if (storedPending && storedPending.source === "checkout") {
          const outcome = await checkStoredPendingOrder(storedPending, {
            isCancelled: () => cancelled,
            currentCartSignature: cartSignatureRef.current,
            isGuestOverride: currentIsGuest,
          });
          if (cancelled) return;

          if (!currentIsGuest && outcome === "unauthorized") {
            redirectingToLogin = true;
            redirectToLogin("/odeme");
            return;
          }
        }

        if (currentIsGuest) {
          const paymentConfig = await storeApi.getPaymentConfig();
          if (cancelled) return;
          setSavedAddresses([]);
          setSelectedAddressId("new");
          setSaveNewAddress(false);
          setCardPaymentEnabled(paymentConfig.cardPaymentEnabled);
          return;
        }

        const currentCustomer = customerRef.current;
        if (currentCustomer) {
          setForm((prev) => ({
            ...prev,
            firstName: prev.firstName || currentCustomer.firstName || "",
            lastName: prev.lastName || currentCustomer.lastName || "",
            email: prev.email || currentCustomer.email || "",
            phone: prev.phone || currentCustomer.phone || "",
          }));
        }

        const [addresses, paymentConfig] = await Promise.all([
          storeApi.getAddresses(),
          storeApi.getPaymentConfig(),
        ]);
        if (cancelled) return;

        setCardPaymentEnabled(paymentConfig.cardPaymentEnabled);
        setSavedAddresses(addresses);
        if (addresses.length > 0) {
          setSelectedAddressId(addresses[0].id);
          const addr = addresses[0];
          setForm((prev) => ({
            ...prev,
            street: addr.address || "",
            city: addr.city || "",
            district: addr.district || "",
            postalCode: addr.postalCode || "",
          }));
        }
      } catch (err) {
        console.error("Bilgiler yüklenirken hata:", err);
      } finally {
        if (!cancelled && !redirectingToLogin) {
          setIsPageLoading(false);
        }
      }
    };

    void loadCheckoutData();

    return () => {
      cancelled = true;
    };
  }, [
    authStatus,
    cartSignatureRef,
    checkStoredPendingOrder,
    customerId,
    hydrated,
    setForm,
  ]);

  const handleAddressSelect = useCallback(
    (id: string | "new") => {
      resetIdempotencyKey();
      setSelectedAddressId(id);
      if (id !== "new") {
        const addr = savedAddresses.find((a) => a.id === id);
        if (addr) {
          setForm((prev) => ({
            ...prev,
            street: addr.address || "",
            city: addr.city || "",
            district: addr.district || "",
            postalCode: addr.postalCode || "",
          }));
        }
      } else {
        setForm((prev) => ({
          ...prev,
          street: "",
          city: "",
          district: "",
          postalCode: "",
        }));
      }
    },
    [resetIdempotencyKey, savedAddresses, setForm],
  );

  const handleToggleSaveNewAddress = useCallback(() => {
    resetIdempotencyKey();
    setSaveNewAddress((prev) => !prev);
  }, [resetIdempotencyKey]);

  const handleNewAddressTitleChange = useCallback(
    (value: string) => {
      resetIdempotencyKey();
      setNewAddressTitle(value);
      setValidationErrors((prev) =>
        prev.newAddressTitle ? { ...prev, newAddressTitle: "" } : prev,
      );
    },
    [resetIdempotencyKey, setValidationErrors],
  );

  return {
    savedAddresses,
    selectedAddressId,
    saveNewAddress,
    newAddressTitle,
    isPageLoading,
    cardPaymentEnabled,
    handleAddressSelect,
    handleToggleSaveNewAddress,
    handleNewAddressTitleChange,
  };
}
