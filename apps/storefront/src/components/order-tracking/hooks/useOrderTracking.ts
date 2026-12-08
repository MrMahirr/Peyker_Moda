"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TurnstileWidgetHandle } from "@/components/security/TurnstileWidget";
import { isApiError, storeApi, type TrackedOrder } from "@/lib/api";
import {
  ORDER_TRACK_RATE_LIMIT_MESSAGE,
  ORDER_TRACK_TURNSTILE_FAILED_MESSAGE,
  ORDER_TRACK_UNAVAILABLE_MESSAGE,
  ORDER_TRACK_VERIFY_FAILED_MESSAGE,
} from "@/lib/api/orderService";
import { setPaymentSessionToken } from "@/lib/payment/paymentSession";
import { isTurnstileEnabled } from "@/lib/security/turnstile";
import { isValidEmail, ORDER_NUMBER_REGEX } from "@/lib/validation";
import type { OrderTrackingFieldErrors, OrderTrackingStep } from "../types";

const SIX_DIGIT_OTP_REGEX = /^\d{6}$/;
const RESEND_COOLDOWN_SECONDS = 60;

export function useOrderTracking() {
  const [step, setStep] = useState<OrderTrackingStep>("request");
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [requestTurnstileToken, setRequestTurnstileToken] = useState<
    string | null
  >(null);
  const [resendTurnstileToken, setResendTurnstileToken] = useState<
    string | null
  >(null);
  const [resendCountdown, setResendCountdown] = useState(0);

  const [isRequesting, setIsRequesting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<OrderTrackingFieldErrors>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [otpResetNonce, setOtpResetNonce] = useState(0);
  const [requestFocusNonce, setRequestFocusNonce] = useState(0);

  const requestTurnstileRef = useRef<TurnstileWidgetHandle | null>(null);
  const resendTurnstileRef = useRef<TurnstileWidgetHandle | null>(null);
  const turnstileRequired = isTurnstileEnabled();

  useEffect(() => {
    if (resendCountdown <= 0) {
      return;
    }

    const timerId = window.setInterval(() => {
      setResendCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [resendCountdown]);

  const handleOrderNumberChange = useCallback((value: string) => {
    setOrderNumber(value.toUpperCase());
    setFieldErrors((prev) =>
      prev.orderNumber ? { ...prev, orderNumber: undefined } : prev,
    );
    setError(null);
  }, []);

  const handleEmailChange = useCallback((value: string) => {
    setEmail(value);
    setFieldErrors((prev) =>
      prev.email ? { ...prev, email: undefined } : prev,
    );
    setError(null);
  }, []);

  const handleCodeChange = useCallback((value: string) => {
    setCode(value);
    setFieldErrors((prev) =>
      prev.code ? { ...prev, code: undefined } : prev,
    );
    setError(null);
  }, []);

  const handleRequestTurnstileToken = useCallback((token: string | null) => {
    setRequestTurnstileToken(token);
    if (token) {
      setFieldErrors((prev) =>
        prev.turnstile ? { ...prev, turnstile: undefined } : prev,
      );
    }
  }, []);

  const handleResendTurnstileToken = useCallback((token: string | null) => {
    setResendTurnstileToken(token);
    if (token) {
      setFieldErrors((prev) =>
        prev.turnstile ? { ...prev, turnstile: undefined } : prev,
      );
    }
  }, []);

  const mapRequestError = (caughtError: unknown): string => {
    if (isApiError(caughtError)) {
      if (caughtError.status === 403 || caughtError.code === "TURNSTILE_FAILED") {
        return caughtError.message || ORDER_TRACK_TURNSTILE_FAILED_MESSAGE;
      }
      if (caughtError.status === 429) {
        return ORDER_TRACK_RATE_LIMIT_MESSAGE;
      }
      if (caughtError.status === 503) {
        return ORDER_TRACK_UNAVAILABLE_MESSAGE;
      }
      if (caughtError.status === 400 && caughtError.message) {
        return caughtError.message;
      }
      return caughtError.message || ORDER_TRACK_UNAVAILABLE_MESSAGE;
    }
    return ORDER_TRACK_UNAVAILABLE_MESSAGE;
  };

  const submitRequestCode = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (isRequesting) return;

      const normalizedOrderNumber = orderNumber.trim().toUpperCase();
      const normalizedEmail = email.trim();
      const nextErrors: OrderTrackingFieldErrors = {};

      if (!normalizedOrderNumber) {
        nextErrors.orderNumber = "Sipariş numarası zorunludur.";
      } else if (!ORDER_NUMBER_REGEX.test(normalizedOrderNumber)) {
        nextErrors.orderNumber =
          "Geçerli bir sipariş numarası giriniz (ör. PM-20260824-14907).";
      }

      if (!isValidEmail(normalizedEmail)) {
        nextErrors.email = "Geçerli bir e-posta adresi giriniz.";
      }

      if (turnstileRequired && !requestTurnstileToken) {
        nextErrors.turnstile = "Lütfen güvenlik doğrulamasını tamamlayın.";
      }

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        return;
      }

      setIsRequesting(true);
      setError(null);
      setFieldErrors({});
      setOrder(null);

      try {
        await storeApi.requestTrackingCode({
          orderNumber: normalizedOrderNumber,
          email: normalizedEmail,
          turnstileToken: requestTurnstileToken ?? undefined,
        });

        setOrderNumber(normalizedOrderNumber);
        setEmail(normalizedEmail);
        setCode("");
        setOtpResetNonce((prev) => prev + 1);
        setStep("verify");
        setResendCountdown(RESEND_COOLDOWN_SECONDS);
        setStatusMessage(
          "Kod gönderildi. Bilgilerinizle eşleşen bir sipariş varsa 6 haneli doğrulama kodu e-posta adresinize iletildi.",
        );
      } catch (caughtError: unknown) {
        const message = mapRequestError(caughtError);
        setError(message);
        if (
          isApiError(caughtError) &&
          (caughtError.status === 403 || caughtError.code === "TURNSTILE_FAILED")
        ) {
          setFieldErrors({ turnstile: message });
        }
      } finally {
        // Turnstile tokenları tek kullanımlıktır; her gönderim denemesinden sonra sıfırla.
        requestTurnstileRef.current?.reset();
        setRequestTurnstileToken(null);
        setIsRequesting(false);
      }
    },
    [email, isRequesting, orderNumber, requestTurnstileToken, turnstileRequired],
  );

  const resendCode = useCallback(async () => {
    if (isResending || resendCountdown > 0) return;

    if (turnstileRequired && !resendTurnstileToken) {
      setFieldErrors((prev) => ({
        ...prev,
        turnstile: "Yeni kod istemek için güvenlik doğrulamasını tamamlayın.",
      }));
      return;
    }

    setIsResending(true);
    setError(null);
    setFieldErrors((prev) => ({ ...prev, turnstile: undefined }));

    try {
      await storeApi.requestTrackingCode({
        orderNumber: orderNumber.trim().toUpperCase(),
        email: email.trim(),
        turnstileToken: resendTurnstileToken ?? undefined,
      });

      setCode("");
      setOtpResetNonce((prev) => prev + 1);
      setResendCountdown(RESEND_COOLDOWN_SECONDS);
      setStatusMessage(
        "Kod gönderildi. Bilgilerinizle eşleşen bir sipariş varsa yeni doğrulama kodu e-posta adresinize iletildi.",
      );
    } catch (caughtError: unknown) {
      const message = mapRequestError(caughtError);
      setError(message);
      if (
        isApiError(caughtError) &&
        (caughtError.status === 403 || caughtError.code === "TURNSTILE_FAILED")
      ) {
        setFieldErrors((prev) => ({ ...prev, turnstile: message }));
      }
    } finally {
      resendTurnstileRef.current?.reset();
      setResendTurnstileToken(null);
      setIsResending(false);
    }
  }, [
    email,
    isResending,
    orderNumber,
    resendCountdown,
    resendTurnstileToken,
    turnstileRequired,
  ]);

  const submitVerifyCode = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (isVerifying) return;

      const normalizedCode = code.trim();
      if (!SIX_DIGIT_OTP_REGEX.test(normalizedCode)) {
        setFieldErrors({
          code: "Lütfen e-posta adresinize gönderilen 6 haneli kodu giriniz.",
        });
        return;
      }

      setIsVerifying(true);
      setError(null);
      setFieldErrors({});

      try {
        const result = await storeApi.verifyTrackingCode({
          orderNumber: orderNumber.trim().toUpperCase(),
          email: email.trim(),
          code: normalizedCode,
        });

        if (result.paymentSessionToken) {
          setPaymentSessionToken(result.id, result.paymentSessionToken);
        }

        setOrder(result);
        setStatusMessage(null);
      } catch (caughtError: unknown) {
        if (isApiError(caughtError)) {
          if (caughtError.status === 400) {
            setError(ORDER_TRACK_VERIFY_FAILED_MESSAGE);
            setFieldErrors({ code: ORDER_TRACK_VERIFY_FAILED_MESSAGE });
            return;
          }
          if (caughtError.status === 429) {
            setError(ORDER_TRACK_RATE_LIMIT_MESSAGE);
            return;
          }
          if (caughtError.status === 503) {
            setError(ORDER_TRACK_UNAVAILABLE_MESSAGE);
            return;
          }
          setError(caughtError.message || ORDER_TRACK_UNAVAILABLE_MESSAGE);
          return;
        }
        setError(ORDER_TRACK_UNAVAILABLE_MESSAGE);
      } finally {
        setIsVerifying(false);
      }
    },
    [code, email, isVerifying, orderNumber],
  );

  const goBackToRequest = useCallback(() => {
    setStep("request");
    setCode("");
    setError(null);
    setFieldErrors({});
    setStatusMessage(null);
    setOrder(null);
    setResendCountdown(0);
    setResendTurnstileToken(null);
    setRequestFocusNonce((prev) => prev + 1);
  }, []);

  const startNewLookup = useCallback(() => {
    setStep("request");
    setOrder(null);
    setCode("");
    setError(null);
    setFieldErrors({});
    setStatusMessage(null);
    setResendCountdown(0);
    setResendTurnstileToken(null);
    setRequestFocusNonce((prev) => prev + 1);
  }, []);

  return {
    step,
    orderNumber,
    email,
    code,
    otpResetNonce,
    requestFocusNonce,
    requestTurnstileToken,
    resendTurnstileToken,
    requestTurnstileRef,
    resendTurnstileRef,
    turnstileRequired,
    resendCountdown,
    isRequesting,
    isResending,
    isVerifying,
    error,
    fieldErrors,
    statusMessage,
    order,
    handleOrderNumberChange,
    handleEmailChange,
    handleCodeChange,
    handleRequestTurnstileToken,
    handleResendTurnstileToken,
    submitRequestCode,
    resendCode,
    submitVerifyCode,
    goBackToRequest,
    startNewLookup,
  };
}
