"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, type Variants } from 'framer-motion';
import { ArrowLeft, CreditCard, Truck, MapPin, User, Phone, Mail, CheckCircle, Loader2, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { CancelPendingOrderDialog } from "@/components/checkout/CancelPendingOrderDialog";
import { CheckoutLegalConsent } from "@/components/checkout/CheckoutLegalConsent";
import { IyzicoPaymentNotice } from "@/components/checkout/IyzicoPaymentNotice";
import { useCompanyInfo } from "@/components/providers/CompanyInfoProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  PaidPreviousOrderBanner,
  PendingOrderBanner,
} from "@/components/checkout/PendingOrderBanner";
import { PendingOrderPanel } from "@/components/checkout/PendingOrderPanel";
import { useIdempotencyKey } from "@/components/checkout/hooks/useIdempotencyKey";
import { usePendingCheckoutOrder } from "@/components/checkout/hooks/usePendingCheckoutOrder";
import { ProtectedRouteConnectionError } from "@/components/shared/protected-route/ProtectedRouteConnectionError";
import { useRetryPayment } from "@/hooks/useRetryPayment";
import { useCart } from "@/lib/CartContext";
import {
  readPendingPaymentOrder,
  writePendingPaymentOrderId,
} from "@/lib/cart/storage";
import { useCartCalculation } from "@/lib/cart/useCartCalculation";
import { isApiError, storeApi, type AddressResponse, type CartUnavailableItem } from "@/lib/api";
import {
  STORE_LEGAL_INFO_INCOMPLETE_CODE,
  STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
} from "@/lib/api/companyService";
import { useAuth } from "@/lib/auth/AuthProvider";
import { redirectToLogin } from "@/lib/auth/navigation";
import {
  buildCheckoutCartSignature,
  buildCheckoutCorePayload,
  buildCheckoutLegalPreviewPayload,
  buildCheckoutOrderPayload,
  CART_ITEMS_UNAVAILABLE_CODE,
  extractUnavailableItemsFromApiError,
  IDEMPOTENCY_KEY_REUSED_CODE,
  IDEMPOTENCY_KEY_REUSED_MESSAGE,
  validateCheckoutShippingLimits,
  type CheckoutFormFields,
} from "@/components/checkout/utils/checkoutPayload";
import {
  ADDRESS_FIELD_LIMITS,
  ORDER_NOTE_MAX_LENGTH,
  ORDER_SHIPPING_LIMITS,
  validateSaveAddressLimits,
} from "@/lib/address/limits";
import { formatPrice } from "@/lib/utils";
import { isValidTurkishMobile } from "@/lib/utils/phone";
import { toast } from "sonner";

const checkoutCardVariants: Variants = {
    hidden: { opacity: 0, scale: 0.95 },
    visible: {
        opacity: 1,
        scale: 1,
        transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
    },
};

export default function CheckoutPage() {
    const router = useRouter();
    const {
        status: authStatus,
        customer,
        connectionError,
        isRetryingSession,
        retrySessionCheck,
    } = useAuth();
    const { items, hydrated, subtotal, clearCart, coupon, applyCoupon } = useCart();
    const { company, refreshCompanyInfo } = useCompanyInfo();
    const [loading, setLoading] = useState(false);
    const [legalAccepted, setLegalAccepted] = useState(false);
    const [legalResetNotice, setLegalResetNotice] = useState(false);
    const [storeOrdersBlockedMessage, setStoreOrdersBlockedMessage] = useState<string | null>(null);
    const [unavailableNotice, setUnavailableNotice] = useState<{
        message: string;
        items: CartUnavailableItem[];
    } | null>(null);
    const [previewLegalVersion, setPreviewLegalVersion] = useState('');
    const [redirecting, setRedirecting] = useState(false);
    const redirectingRef = useRef(false);
    const hasAttemptedCompanyRefreshRef = useRef(false);
    const acceptedPayloadKeyRef = useRef<string | null>(null);
    const checkoutHeadingRef = useRef<HTMLHeadingElement>(null);
    const wasShowingPendingPanelRef = useRef(false);
    const wasShowingPendingBannerRef = useRef(false);
    const [step, setStep] = useState<'info' | 'payment' | 'success'>('info');
    const [orderNumber, setOrderNumber] = useState('');
    const [orderReservationExpiresAt, setOrderReservationExpiresAt] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

    // Address & Auth State
    const [savedAddresses, setSavedAddresses] = useState<AddressResponse[]>([]);
    const [selectedAddressId, setSelectedAddressId] = useState<string | 'new'>('new');
    const [saveNewAddress, setSaveNewAddress] = useState(false);
    const [newAddressTitle, setNewAddressTitle] = useState('Ev');
    const [isPageLoading, setIsPageLoading] = useState(true);
    const [cardPaymentEnabled, setCardPaymentEnabled] = useState(false);
    const {
        retryPayment,
        isRetrying: retryingPayment,
        isRedirecting: redirectingRetryPayment,
    } = useRetryPayment({ source: 'checkout' });
    const {
        getOrCreateKey: getOrCreateIdempotencyKey,
        resetKey: resetIdempotencyKey,
    } = useIdempotencyKey();
    const {
        pendingCardOrder,
        setPendingCardOrder,
        paidPreviousOrder,
        dismissedCheckError,
        isRechecking,
        isCancelling,
        cancelDialogOpen,
        cancelError,
        checkStoredPendingOrder,
        recheckPendingOrder,
        openCancelDialog,
        handleCancelDialogOpenChange,
        confirmCancelPendingOrder,
        ignorePendingCheckError,
        dismissPaidPreviousOrder,
    } = usePendingCheckoutOrder({
        resetIdempotencyKey,
        onCheckoutError: (message) => setError(message),
        onClearCheckoutError: () => setError(null),
    });
    const {
        cartSummary,
        isCalculatingCart,
        calculationError,
        hasInvalidCoupon,
        invalidatedCouponNotice,
        unavailableItems,
        hasUnavailableItems,
        getLinePricing,
        refreshCartCalculation,
    } = useCartCalculation();

    const [form, setForm] = useState<CheckoutFormFields>({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        street: '',
        city: '',
        district: '',
        postalCode: '',
        paymentMethod: 'CASH',
        notes: ''
    });

    const displaySubtotal = cartSummary ? cartSummary.subtotal : subtotal;
    const displayDiscount = cartSummary ? cartSummary.discount : 0;
    const displayShipping = cartSummary ? cartSummary.shippingCost : null;
    const displayTotal = cartSummary ? cartSummary.total : null;
    const isSavingNewAddress = selectedAddressId === 'new' && saveNewAddress;
    const activeAddressLimits = isSavingNewAddress
        ? ADDRESS_FIELD_LIMITS
        : ORDER_SHIPPING_LIMITS;
    const effectiveLegalVersion = previewLegalVersion || company.legalVersion;
    const isStoreOrdersBlocked =
        !company.isComplete || Boolean(storeOrdersBlockedMessage);
    const storeOrdersBlockedNotice =
        storeOrdersBlockedMessage ||
        (!company.isComplete ? STORE_LEGAL_INFO_INCOMPLETE_MESSAGE : null);

    const currentCartSignature = useMemo(
        () => buildCheckoutCartSignature(items, coupon),
        [coupon, items],
    );
    const cartSignatureRef = useRef(currentCartSignature);

    useEffect(() => {
        cartSignatureRef.current = currentCartSignature;
    }, [currentCartSignature]);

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

    useEffect(() => {
        if (
            legalAccepted &&
            acceptedPayloadKeyRef.current !== null &&
            acceptedPayloadKeyRef.current !== checkoutCorePayloadKey
        ) {
            setLegalAccepted(false);
            setLegalResetNotice(true);
            acceptedPayloadKeyRef.current = null;
        }
    }, [checkoutCorePayloadKey, legalAccepted]);

    const handleLegalAcceptedChange = (checked: boolean) => {
        setLegalAccepted(checked);
        if (checked) {
            acceptedPayloadKeyRef.current = checkoutCorePayloadKey;
            setLegalResetNotice(false);
            if (validationErrors.legalConsent) {
                setValidationErrors(prev => ({ ...prev, legalConsent: '' }));
            }
        } else {
            acceptedPayloadKeyRef.current = null;
        }
    };

    const handleStoreOrdersBlocked = (message: string) => {
        setStoreOrdersBlockedMessage(message || STORE_LEGAL_INFO_INCOMPLETE_MESSAGE);
        void refreshCompanyInfo();
    };

    const handleCartItemsUnavailable = (
        message: string,
        unavailable: CartUnavailableItem[],
    ) => {
        setUnavailableNotice({
            message: message || 'Sepetinizdeki bazı ürünler artık satın alınamıyor.',
            items: unavailable,
        });
    };

    const activeUnavailableItems =
        unavailableNotice?.items.length
            ? unavailableNotice.items
            : unavailableItems;
    const activeUnavailableMessage =
        unavailableNotice?.message ||
        (hasUnavailableItems
            ? 'Sepetinizdeki bazı ürünler artık satın alınamıyor.'
            : null);
    const isCartUnavailable =
        Boolean(unavailableNotice) || hasUnavailableItems;

    const customerRef = useRef(customer);
    useEffect(() => {
        customerRef.current = customer;
    }, [customer]);

    const customerId = customer?.id ?? null;

    useEffect(() => {
        let cancelled = false;
        let redirectingToLogin = false;

        if (!hydrated || authStatus === 'loading') {
            return () => {
                cancelled = true;
            };
        }

        const checkAuthAndLoadData = async () => {
            if (authStatus !== 'authenticated') {
                redirectingToLogin = true;
                toast.info('Ödeme sayfasına erişmek için giriş yapmalısınız.');
                router.replace('/giris?returnUrl=/odeme');
                return;
            }

            try {
                // Recover any pending card order created before a session expiry / reload
                // so returning to /odeme never creates a duplicate order. The check never
                // blocks the form load: the pending panel / banner is derived from state.
                const storedPending = readPendingPaymentOrder();
                if (storedPending) {
                    const outcome = await checkStoredPendingOrder(storedPending, {
                        isCancelled: () => cancelled,
                        currentCartSignature: cartSignatureRef.current,
                    });
                    if (cancelled) return;

                    if (outcome === 'unauthorized') {
                        redirectingToLogin = true;
                        redirectToLogin('/odeme');
                        return;
                    }
                }

                // Load User from AuthProvider
                const currentCustomer = customerRef.current;
                if (currentCustomer) {
                    setForm(prev => ({
                        ...prev,
                        firstName: prev.firstName || currentCustomer.firstName || '',
                        lastName: prev.lastName || currentCustomer.lastName || '',
                        email: prev.email || currentCustomer.email || '',
                        phone: prev.phone || currentCustomer.phone || ''
                    }));
                }

                // Load Addresses & Payment Config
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
                    setForm(prev => ({
                        ...prev,
                        street: addr.address || '',
                        city: addr.city || '',
                        district: addr.district || '',
                        postalCode: addr.postalCode || ''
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

        void checkAuthAndLoadData();

        return () => {
            cancelled = true;
        };
    }, [authStatus, customerId, router, hydrated, checkStoredPendingOrder]);

    const handleAddressSelect = (id: string | 'new') => {
        resetIdempotencyKey();
        setSelectedAddressId(id);
        if (id !== 'new') {
            const addr = savedAddresses.find(a => a.id === id);
            if (addr) {
                setForm(prev => ({
                    ...prev,
                    street: addr.address || '',
                    city: addr.city || '',
                    district: addr.district || '',
                    postalCode: addr.postalCode || ''
                }));
            }
        } else {
            setForm(prev => ({
                ...prev,
                street: '',
                city: '',
                district: '',
                postalCode: ''
            }));
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        resetIdempotencyKey();
        setForm({ ...form, [e.target.name]: e.target.value });
        if (validationErrors[e.target.name]) {
            setValidationErrors(prev => ({ ...prev, [e.target.name]: '' }));
        }
        if (e.target.name === 'firstName' && validationErrors.lastName) {
            setValidationErrors(prev => ({ ...prev, lastName: '' }));
        }
        if (e.target.name === 'paymentMethod' && validationErrors.phone) {
            setValidationErrors(prev => ({ ...prev, phone: '' }));
        }
    };

    const handleRetryCardPayment = async () => {
        if (!pendingCardOrder) return;
        setError(null);
        await retryPayment(pendingCardOrder.id, (message) => {
            setError(message);
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading || redirectingRef.current || isStoreOrdersBlocked || hasInvalidCoupon) return;
        setError(null);
        setValidationErrors({});
        
        // Manual validation
        const errors: Record<string, string> = {};
        if (!form.firstName.trim()) errors.firstName = "Ad zorunludur";
        if (!form.lastName.trim()) errors.lastName = "Soyad zorunludur";
        if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) errors.email = "Geçerli bir e-posta adresi giriniz";
        if (!form.phone.trim()) {
            errors.phone = "Telefon numarası zorunludur";
        } else if (
            form.paymentMethod === 'CREDIT_CARD' &&
            !isValidTurkishMobile(form.phone)
        ) {
            errors.phone = "Kartla ödeme için geçerli bir cep telefonu girin (05XX XXX XX XX)";
        }
        
        if (!form.street.trim()) errors.street = "Adres detayları zorunludur";
        if (!form.district.trim()) errors.district = "İlçe zorunludur";
        if (!form.city.trim()) errors.city = "Şehir zorunludur";
        
        if (isSavingNewAddress) {
            const saveAddressErrors = validateSaveAddressLimits({
                title: newAddressTitle,
                fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
                phone: form.phone,
                address: form.street,
                city: form.city,
                district: form.district,
                postalCode: form.postalCode,
            });
            if (saveAddressErrors.title) errors.newAddressTitle = saveAddressErrors.title;
            if (saveAddressErrors.fullName && !errors.firstName && !errors.lastName) {
                errors.lastName = saveAddressErrors.fullName;
            }
            if (saveAddressErrors.phone && !errors.phone) errors.phone = saveAddressErrors.phone;
            if (saveAddressErrors.address && !errors.street) errors.street = saveAddressErrors.address;
            if (saveAddressErrors.city && !errors.city) errors.city = saveAddressErrors.city;
            if (saveAddressErrors.district && !errors.district) errors.district = saveAddressErrors.district;
            if (saveAddressErrors.postalCode) errors.postalCode = saveAddressErrors.postalCode;
        }

        const orderLimitErrors = validateCheckoutShippingLimits(form);
        if (orderLimitErrors.lastName && !errors.firstName && !errors.lastName) {
            errors.lastName = orderLimitErrors.lastName;
        }
        if (orderLimitErrors.phone && !errors.phone) errors.phone = orderLimitErrors.phone;
        if (orderLimitErrors.email && !errors.email) errors.email = orderLimitErrors.email;
        if (orderLimitErrors.street && !errors.street) errors.street = orderLimitErrors.street;
        if (orderLimitErrors.city && !errors.city) errors.city = orderLimitErrors.city;
        if (orderLimitErrors.district && !errors.district) errors.district = orderLimitErrors.district;
        if (orderLimitErrors.postalCode && !errors.postalCode) {
            errors.postalCode = orderLimitErrors.postalCode;
        }
        if (orderLimitErrors.notes) errors.notes = orderLimitErrors.notes;

        if (!legalAccepted) {
            errors.legalConsent = "Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi'ni onaylamalısınız";
        }

        if (Object.keys(errors).length > 0) {
            setValidationErrors(errors);
            toast.error(
                Object.keys(errors).length === 1 && errors.legalConsent
                    ? "Lütfen Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi'ni onaylayınız."
                    : "Lütfen formdaki hatalı veya eksik alanları kontrol ediniz."
            );
            return;
        }

        if (!effectiveLegalVersion) {
            const versionMessage = "Sözleşme sürümü doğrulanamadı. Lütfen sayfayı yenileyin veya sözleşme metinlerini açın.";
            setError(versionMessage);
            toast.error(versionMessage);
            return;
        }

        setLoading(true);

        try {
            // 1. Save new address if requested
            if (isSavingNewAddress) {
                await storeApi.addAddress({
                    title: newAddressTitle || 'Yeni Adres',
                    fullName: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
                    phone: form.phone,
                    address: form.street,
                    city: form.city,
                    district: form.district,
                    postalCode: form.postalCode,
                    type: 'home'
                });
            }

            if (form.paymentMethod === 'CREDIT_CARD' && !cardPaymentEnabled) {
                setError('Online kredi kartı ödemesi şu anda aktif değildir. Lütfen başka bir ödeme yöntemi seçiniz.');
                toast.error('Online kredi kartı ödemesi şu anda aktif değildir.');
                return;
            }

            // 2. Create Order (Pending Payment)
            const checkoutPayload = buildCheckoutOrderPayload({
                items,
                form,
                coupon,
                expectedTotal: displayTotal !== null ? displayTotal : undefined,
                legalVersion: effectiveLegalVersion,
            });
            const idempotencyKey = getOrCreateIdempotencyKey(
                JSON.stringify(checkoutPayload)
            );

            const orderResult = await storeApi.createOrder(checkoutPayload, {
                idempotencyKey
            });

            if (form.paymentMethod === 'CREDIT_CARD') {
                writePendingPaymentOrderId(orderResult.id, currentCartSignature);
                try {
                    const paymentInit = await storeApi.initializePayment({
                        orderId: orderResult.id,
                    });
                    if (!paymentInit.paymentPageUrl) {
                        throw new Error('Ödeme sayfası adresi alınamadı.');
                    }
                    resetIdempotencyKey();
                    redirectingRef.current = true;
                    setRedirecting(true);
                    window.location.assign(paymentInit.paymentPageUrl);
                    return;
                } catch (paymentError: unknown) {
                    writePendingPaymentOrderId(orderResult.id, currentCartSignature);
                    if (isApiError(paymentError) && paymentError.status === 401) {
                        redirectingRef.current = true;
                        setRedirecting(true);
                        toast.info('Siparişiniz oluşturuldu. Ödemeyi tamamlamak için tekrar giriş yapın.');
                        redirectToLogin('/odeme');
                        return;
                    }
                    const paymentErrorMessage = isApiError(paymentError)
                        ? paymentError.message
                        : paymentError instanceof Error && paymentError.message
                            ? paymentError.message
                            : 'Kart ödemesi başlatılamadı.';
                    setPendingCardOrder({
                        id: orderResult.id,
                        orderNumber: orderResult.orderNumber,
                        reservationExpiresAt: orderResult.reservationExpiresAt ?? null,
                        canRetryPayment: true,
                        recoveredFromSession: false,
                        cartSignature: currentCartSignature,
                        checkError: null,
                    });
                    setError(
                        `Siparişiniz oluşturuldu ancak kart ödemesi başlatılamadı: ${paymentErrorMessage}`,
                    );
                    toast.error(paymentErrorMessage);
                    return;
                }
            }

            resetIdempotencyKey();
            setOrderNumber(orderResult.orderNumber);
            setOrderReservationExpiresAt(orderResult.reservationExpiresAt ?? null);
            clearCart();
            toast.success('Siparişiniz başarıyla oluşturuldu!');
            setStep('success');

        } catch (caughtError: unknown) {
            if (isApiError(caughtError)) {
                if (caughtError.status === 401) {
                    redirectingRef.current = true;
                    setRedirecting(true);
                    toast.info('Oturumunuz sona erdi. Ödemeye devam etmek için tekrar giriş yapın.');
                    redirectToLogin('/odeme');
                    return;
                }

                if (
                    caughtError.status === 400 &&
                    caughtError.code === CART_ITEMS_UNAVAILABLE_CODE
                ) {
                    resetIdempotencyKey();
                    const unavailable = extractUnavailableItemsFromApiError(caughtError);
                    const message =
                        caughtError.message ||
                        'Sepetinizdeki bazı ürünler artık satın alınamıyor.';
                    setUnavailableNotice({
                        message,
                        items: unavailable,
                    });
                    setError(null);
                    toast.error(message);
                    refreshCartCalculation();
                    return;
                }

                if (
                    caughtError.status === 409 &&
                    caughtError.code === 'PRICE_CHANGED'
                ) {
                    resetIdempotencyKey();
                    const message =
                        caughtError.message ||
                        'Sepet tutarı değişti. Lütfen güncel tutarı kontrol edin.';
                    setError(message);
                    toast.error(message);
                    refreshCartCalculation();
                    return;
                }

                if (
                    caughtError.status === 409 &&
                    caughtError.code === 'LEGAL_VERSION_CHANGED'
                ) {
                    resetIdempotencyKey();
                    setLegalAccepted(false);
                    setLegalResetNotice(false);
                    acceptedPayloadKeyRef.current = null;
                    setPreviewLegalVersion('');
                    const message =
                        caughtError.message ||
                        'Sözleşme metinleri güncellendi, lütfen yeniden onaylayın.';
                    setError(message);
                    toast.warning(message);
                    await refreshCompanyInfo();
                    return;
                }

                if (caughtError.code === STORE_LEGAL_INFO_INCOMPLETE_CODE) {
                    resetIdempotencyKey();
                    const message =
                        caughtError.message || STORE_LEGAL_INFO_INCOMPLETE_MESSAGE;
                    setStoreOrdersBlockedMessage(message);
                    toast.error(message);
                    void refreshCompanyInfo();
                    return;
                }

                if (
                    caughtError.status === 422 &&
                    caughtError.code === IDEMPOTENCY_KEY_REUSED_CODE
                ) {
                    resetIdempotencyKey();
                    setError(IDEMPOTENCY_KEY_REUSED_MESSAGE);
                    toast.error(IDEMPOTENCY_KEY_REUSED_MESSAGE);
                    return;
                }

                if (
                    caughtError.status === 409 &&
                    caughtError.code === 'CHECKOUT_IN_PROGRESS'
                ) {
                    const message = 'Siparişiniz işleniyor, lütfen bekleyin.';
                    setError(message);
                    toast.warning(message);
                    return;
                }

                if (
                    caughtError.status >= 400 &&
                    caughtError.status < 500 &&
                    caughtError.status !== 408 &&
                    caughtError.status !== 429
                ) {
                    resetIdempotencyKey();
                }

                setError(caughtError.message);
                toast.error(caughtError.message);
                return;
            }

            const fallbackMessage =
                caughtError instanceof Error && caughtError.message
                    ? caughtError.message
                    : 'Sipariş oluşturulurken bir hata oluştu. Lütfen tekrar deneyiniz.';
            setError(fallbackMessage);
            toast.error(fallbackMessage);
        } finally {
            if (!redirectingRef.current) {
                setLoading(false);
            }
        }
    };

    const hasCartItems = items.length > 0;
    const isPendingSameCart =
        !pendingCardOrder?.cartSignature ||
        pendingCardOrder.cartSignature === currentCartSignature;
    const showPendingPanel =
        !isPageLoading &&
        hydrated &&
        Boolean(pendingCardOrder) &&
        step !== 'success' &&
        (pendingCardOrder?.checkError
            ? !dismissedCheckError
            : !hasCartItems || isPendingSameCart);
    const showPendingBanner =
        !isPageLoading &&
        hydrated &&
        Boolean(pendingCardOrder) &&
        step !== 'success' &&
        !showPendingPanel;

    useEffect(() => {
        const justClosedPendingPanel =
            wasShowingPendingPanelRef.current && !showPendingPanel;
        const justClearedPendingBanner =
            wasShowingPendingBannerRef.current &&
            !showPendingBanner &&
            !showPendingPanel;

        wasShowingPendingPanelRef.current = showPendingPanel;
        wasShowingPendingBannerRef.current = showPendingBanner;

        if (
            (justClosedPendingPanel || justClearedPendingBanner) &&
            step !== 'success'
        ) {
            const frameId = window.requestAnimationFrame(() => {
                checkoutHeadingRef.current?.focus();
            });
            return () => window.cancelAnimationFrame(frameId);
        }
    }, [showPendingPanel, showPendingBanner, step]);

    if (authStatus === 'loading' && connectionError) {
        return (
            <ProtectedRouteConnectionError
                isRetrying={isRetryingSession}
                onRetry={retrySessionCheck}
            />
        );
    }

    if (isPageLoading || !hydrated) {
        return (
            <div className="min-h-screen bg-stone-50 font-sans text-stone-900 flex flex-col items-center justify-center">
                <Loader2 className="w-10 h-10 text-amber-600 animate-spin mb-4" />
                <p className="text-stone-500">Bilgileriniz yükleniyor...</p>
            </div>
        );
    }

    const cancelPendingDialog = pendingCardOrder ? (
        <CancelPendingOrderDialog
            open={cancelDialogOpen}
            orderNumber={pendingCardOrder.orderNumber || undefined}
            isCancelling={isCancelling}
            error={cancelError}
            onOpenChange={handleCancelDialogOpenChange}
            onConfirm={() => void confirmCancelPendingOrder()}
        />
    ) : null;

    if (pendingCardOrder && showPendingPanel) {
        return (
            <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
                <Header />
                <main className="container mx-auto px-4 py-32">
                    <PendingOrderPanel
                        pendingOrder={pendingCardOrder}
                        error={error}
                        retryingPayment={retryingPayment}
                        redirectingRetryPayment={redirectingRetryPayment}
                        isCancelling={isCancelling}
                        isRechecking={isRechecking}
                        onRetryPayment={handleRetryCardPayment}
                        onCancelClick={openCancelDialog}
                        onRecheckStatus={() => void recheckPendingOrder()}
                        onIgnoreAndContinue={ignorePendingCheckError}
                    />
                </main>
                <Footer />
                {cancelPendingDialog}
            </div>
        );
    }

    if (items.length === 0 && step !== 'success') {
        return (
            <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
                <Header />
                <main className="container mx-auto px-4 py-32 text-center">
                    {paidPreviousOrder && (
                        <div className="mx-auto mb-8 max-w-2xl">
                            <PaidPreviousOrderBanner
                                notice={paidPreviousOrder}
                                hasCartItems={false}
                                onDismiss={dismissPaidPreviousOrder}
                            />
                        </div>
                    )}
                    <h1
                        ref={checkoutHeadingRef}
                        tabIndex={-1}
                        className="text-2xl font-serif font-bold mb-4 focus:outline-none"
                    >
                        Sepetiniz boş
                    </h1>
                    <p className="text-stone-500 mb-8">Ödeme yapmak için önce sepetinize ürün ekleyin.</p>
                    <Link href="/">
                        <Button className="bg-stone-900 hover:bg-amber-600">Alışverişe Başla</Button>
                    </Link>
                </main>
                <Footer />
            </div>
        );
    }

    if (step === 'success') {
        return (
            <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
                <Header />
                <main className="container mx-auto px-4 py-32">
                    <motion.div
                        variants={checkoutCardVariants}
                        initial="hidden"
                        animate="visible"
                        className="max-w-lg mx-auto bg-white rounded-2xl shadow-lg p-8 text-center"
                    >
                        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                            <CheckCircle className="w-10 h-10 text-green-600" />
                        </div>
                        <h1 className="text-2xl font-serif font-bold mb-2">Siparişiniz Alındı!</h1>
                        <p className="text-stone-500 mb-4">Siparişiniz başarıyla oluşturuldu.</p>
                        <div className="bg-stone-100 rounded-lg p-4 mb-6">
                            <p className="text-sm text-stone-600">Sipariş Numaranız</p>
                            <p className="text-2xl font-mono font-bold text-amber-600">{orderNumber}</p>
                        </div>
                        {orderReservationExpiresAt && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 mb-6 text-sm text-amber-900">
                                <p className="font-semibold">Ödeme için son tarih</p>
                                <p className="mt-0.5 font-mono font-medium">
                                    {new Date(orderReservationExpiresAt).toLocaleString('tr-TR', {
                                        year: 'numeric',
                                        month: 'long',
                                        day: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </p>
                            </div>
                        )}
                        <p className="text-sm text-stone-500 mb-8">
                            Sipariş durumunuzu takip etmek için bu numarayı saklayın.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <Link href="/" className="flex-1">
                                <Button variant="outline" className="w-full">Ana Sayfa</Button>
                            </Link>
                            <Link href="/siparis-takip" className="flex-1">
                                <Button className="w-full bg-stone-900 hover:bg-amber-600">Siparişi Takip Et</Button>
                            </Link>
                        </div>
                    </motion.div>
                </main>
                <Footer />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
            <Header />

            <main className="container mx-auto px-4 md:px-8 py-24 md:py-32">
                <div className="mb-8">
                    <Link href="/sepet" className="inline-flex items-center gap-2 text-stone-500 hover:text-stone-900 transition-colors">
                        <ArrowLeft className="w-4 h-4" />
                        Sepete Dön
                    </Link>
                </div>

                <h1
                    ref={checkoutHeadingRef}
                    tabIndex={-1}
                    className="text-3xl md:text-4xl font-serif font-bold mb-8 focus:outline-none"
                >
                    Ödeme
                </h1>

                {paidPreviousOrder && (
                    <PaidPreviousOrderBanner
                        notice={paidPreviousOrder}
                        hasCartItems={hasCartItems}
                        onDismiss={dismissPaidPreviousOrder}
                    />
                )}

                {showPendingBanner && pendingCardOrder && (
                    <PendingOrderBanner
                        pendingOrder={pendingCardOrder}
                        retryingPayment={retryingPayment}
                        redirectingRetryPayment={redirectingRetryPayment}
                        isCancelling={isCancelling}
                        isRechecking={isRechecking}
                        onRetryPayment={handleRetryCardPayment}
                        onCancelClick={openCancelDialog}
                        onRecheckStatus={() => void recheckPendingOrder()}
                    />
                )}

                {storeOrdersBlockedNotice && (
                    <div
                        role="alert"
                        className="mb-6 rounded-xl border border-amber-200 bg-amber-50/90 px-5 py-4 text-amber-950 shadow-xs flex items-start gap-3"
                    >
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="space-y-1 text-sm leading-relaxed">
                            <p className="font-semibold text-amber-950">
                                Sipariş Alımı Geçici Olarak Durduruldu
                            </p>
                            <p className="text-amber-900/90">{storeOrdersBlockedNotice}</p>
                        </div>
                    </div>
                )}

                {activeUnavailableMessage && (
                    <div
                        role="alert"
                        className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-5 py-4 text-rose-950 shadow-xs space-y-3"
                    >
                        <div className="flex items-start gap-3">
                            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div className="space-y-1 text-sm leading-relaxed">
                                <p className="font-semibold text-rose-950">
                                    {activeUnavailableMessage}
                                </p>
                                {activeUnavailableItems.length > 0 && (
                                    <ul className="list-disc pl-5 space-y-1 text-rose-900/90">
                                        {activeUnavailableItems.map((item) => (
                                            <li key={item.variantId}>
                                                {item.productName ? `${item.productName}: ` : ''}
                                                {item.message}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                        <div className="pl-8">
                            <Button
                                asChild
                                size="sm"
                                className="bg-stone-900 hover:bg-amber-600 text-white"
                            >
                                <Link href="/sepet">
                                    <ArrowLeft className="w-4 h-4 mr-2" />
                                    Sepete Dön ve Güncelle
                                </Link>
                            </Button>
                        </div>
                    </div>
                )}

                {error && (
                    <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-600 rounded-lg flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5" />
                        {error}
                    </div>
                )}

                <div className="flex flex-col lg:flex-row gap-12">
                    {/* Form Sol */}
                    <form onSubmit={handleSubmit} className="flex-1 space-y-8">
                        {/* Kişisel Bilgiler */}
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-stone-100">
                            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                                <User className="w-5 h-5 text-amber-600" />
                                Kişisel Bilgiler
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <Input name="firstName" placeholder="Ad" maxLength={activeAddressLimits.fullName} value={form.firstName} onChange={handleChange} className={validationErrors.firstName ? "border-rose-500" : ""} />
                                    {validationErrors.firstName && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.firstName}</span>}
                                </div>
                                <div>
                                    <Input name="lastName" placeholder="Soyad" maxLength={activeAddressLimits.fullName} value={form.lastName} onChange={handleChange} className={validationErrors.lastName ? "border-rose-500" : ""} />
                                    {validationErrors.lastName && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.lastName}</span>}
                                </div>
                                <div>
                                    <div className="relative">
                                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                                        <Input name="email" type="email" placeholder="E-posta" maxLength={ORDER_SHIPPING_LIMITS.email} className={`pl-10 ${validationErrors.email ? "border-rose-500" : ""}`} value={form.email} onChange={handleChange} />
                                    </div>
                                    {validationErrors.email && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.email}</span>}
                                </div>
                                <div>
                                    <div className="relative">
                                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                                        <Input name="phone" placeholder="Telefon" maxLength={activeAddressLimits.phone} className={`pl-10 ${validationErrors.phone ? "border-rose-500" : ""}`} value={form.phone} onChange={handleChange} />
                                    </div>
                                    {validationErrors.phone && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.phone}</span>}
                                </div>
                            </div>
                        </div>

                        {/* Adres */}
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-stone-100">
                            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                                <MapPin className="w-5 h-5 text-amber-600" />
                                Teslimat Adresi
                            </h2>

                            {savedAddresses.length > 0 && (
                                <div className="mb-6 space-y-3">
                                    <Label className="text-stone-500">Kayıtlı Adreslerinizden Seçin</Label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {savedAddresses.map(addr => (
                                            <div 
                                                key={addr.id}
                                                onClick={() => handleAddressSelect(addr.id)}
                                                className={`p-3 border rounded-lg cursor-pointer transition-all ${selectedAddressId === addr.id ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500' : 'border-stone-200 hover:border-stone-300'}`}
                                            >
                                                <div className="font-medium flex justify-between items-center mb-1">
                                                    <span>{addr.title}</span>
                                                    {selectedAddressId === addr.id && <CheckCircle className="w-4 h-4 text-amber-600" />}
                                                </div>
                                                <p className="text-sm text-stone-500 line-clamp-2">{addr.address}, {addr.district}/{addr.city}</p>
                                            </div>
                                        ))}
                                        <div 
                                            onClick={() => handleAddressSelect('new')}
                                            className={`p-3 border rounded-lg cursor-pointer transition-all flex items-center justify-center ${selectedAddressId === 'new' ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500' : 'border-stone-200 hover:border-stone-300'}`}
                                        >
                                            <span className="font-medium">+ Yeni Adres Ekle</span>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="space-y-4">
                                <div>
                                    <Input name="street" placeholder="Adres (Sokak, Kapı No)" maxLength={activeAddressLimits.address} value={form.street} onChange={handleChange} disabled={selectedAddressId !== 'new' && savedAddresses.length > 0} className={validationErrors.street ? "border-rose-500" : ""} />
                                    {validationErrors.street && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.street}</span>}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <Input name="district" placeholder="İlçe" maxLength={activeAddressLimits.district} value={form.district} onChange={handleChange} disabled={selectedAddressId !== 'new' && savedAddresses.length > 0} className={validationErrors.district ? "border-rose-500" : ""} />
                                        {validationErrors.district && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.district}</span>}
                                    </div>
                                    <div>
                                        <Input name="city" placeholder="Şehir" maxLength={activeAddressLimits.city} value={form.city} onChange={handleChange} disabled={selectedAddressId !== 'new' && savedAddresses.length > 0} className={validationErrors.city ? "border-rose-500" : ""} />
                                        {validationErrors.city && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.city}</span>}
                                    </div>
                                    <div>
                                        <Input name="postalCode" placeholder="Posta Kodu" maxLength={activeAddressLimits.postalCode} value={form.postalCode} onChange={handleChange} disabled={selectedAddressId !== 'new' && savedAddresses.length > 0} className={validationErrors.postalCode ? "border-rose-500" : ""} />
                                        {validationErrors.postalCode && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.postalCode}</span>}
                                    </div>
                                </div>
                            </div>

                            {selectedAddressId === 'new' && (
                                <div className="mt-6 pt-4 border-t border-stone-100">
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                resetIdempotencyKey();
                                                setSaveNewAddress(!saveNewAddress);
                                            }}
                                            className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${saveNewAddress ? "bg-amber-600 border-amber-600" : "border-stone-300"}`}
                                        >
                                            {saveNewAddress && <CheckCircle className="w-3 h-3 text-white" />}
                                        </button>
                                        <Label
                                            className="cursor-pointer"
                                            onClick={() => {
                                                resetIdempotencyKey();
                                                setSaveNewAddress(!saveNewAddress);
                                            }}
                                        >
                                            Bu adresi sonraki alışverişlerim için kaydet
                                        </Label>
                                    </div>
                                    {saveNewAddress && (
                                        <div className="mt-3 ml-8">
                                            <Input 
                                                placeholder="Adres Başlığı (örn: Ev, İş)" 
                                                maxLength={ADDRESS_FIELD_LIMITS.title}
                                                value={newAddressTitle} 
                                                onChange={(e) => {
                                                    resetIdempotencyKey();
                                                    setNewAddressTitle(e.target.value);
                                                    if (validationErrors.newAddressTitle) {
                                                        setValidationErrors(prev => ({ ...prev, newAddressTitle: '' }));
                                                    }
                                                }}
                                                className={`max-w-xs ${validationErrors.newAddressTitle ? "border-rose-500" : ""}`}
                                            />
                                            {validationErrors.newAddressTitle && <span className="text-xs text-rose-500 mt-1 block">{validationErrors.newAddressTitle}</span>}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Ödeme Yöntemi */}
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-stone-100">
                            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                                <CreditCard className="w-5 h-5 text-amber-600" />
                                Ödeme Yöntemi
                            </h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                                {[
                                    { value: 'CASH', label: 'Kapıda Ödeme', icon: Truck },
                                    ...(cardPaymentEnabled
                                        ? [
                                              {
                                                  value: 'CREDIT_CARD',
                                                  label: 'Kredi / Banka Kartı',
                                                  icon: CreditCard,
                                              },
                                          ]
                                        : []),
                                ].map(method => (
                                    <label
                                        key={method.value}
                                        className={`flex items-center gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${form.paymentMethod === method.value
                                            ? 'border-amber-500 bg-amber-50'
                                            : 'border-stone-200 hover:border-stone-300'
                                            }`}
                                    >
                                        <input
                                            type="radio"
                                            name="paymentMethod"
                                            value={method.value}
                                            checked={form.paymentMethod === method.value}
                                            onChange={handleChange}
                                            className="hidden"
                                        />
                                        <method.icon className={`w-5 h-5 ${form.paymentMethod === method.value ? 'text-amber-600' : 'text-stone-400'}`} />
                                        <span className={form.paymentMethod === method.value ? 'font-medium' : ''}>{method.label}</span>
                                    </label>
                                ))}
                            </div>

                            {form.paymentMethod === 'CASH' && (
                                <p className="text-sm text-stone-500 bg-stone-50 p-4 rounded-lg">
                                    Ödemeyi siparişiniz teslim edildiğinde nakit veya kredi kartı ile kuryeye yapabilirsiniz.
                                </p>
                            )}
                            {form.paymentMethod === 'CREDIT_CARD' && (
                                <IyzicoPaymentNotice />
                            )}
                        </div>

                        <div className="bg-white p-6 rounded-xl shadow-sm border border-stone-100">
                            <h2 className="text-lg font-semibold mb-4"><label htmlFor="checkout-order-notes">Sipariş Notu (Opsiyonel)</label></h2>
                            <textarea
                                id="checkout-order-notes"
                                name="notes"
                                rows={3}
                                maxLength={ORDER_NOTE_MAX_LENGTH}
                                aria-describedby="checkout-order-notes-counter"
                                aria-invalid={Boolean(validationErrors.notes)}
                                placeholder="Teslimat ile ilgili özel taleplerinizi yazabilirsiniz..."
                                className={`w-full border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-amber-500 ${validationErrors.notes ? 'border-rose-500' : 'border-stone-200'}`}
                                value={form.notes}
                                onChange={handleChange}
                            />
                            <div className="mt-1 flex items-start justify-between gap-3">
                                <span className="text-xs text-rose-500" role={validationErrors.notes ? 'alert' : undefined}>
                                    {validationErrors.notes}
                                </span>
                                <span
                                    id="checkout-order-notes-counter"
                                    className="shrink-0 text-xs text-stone-500"
                                >
                                    {form.notes.length}/{ORDER_NOTE_MAX_LENGTH}
                                </span>
                            </div>
                        </div>

                        <CheckoutLegalConsent
                            accepted={legalAccepted}
                            onAcceptedChange={handleLegalAcceptedChange}
                            previewPayload={legalPreviewPayload}
                            legalVersion={effectiveLegalVersion}
                            onVersionResolved={setPreviewLegalVersion}
                            onStoreOrdersBlocked={handleStoreOrdersBlocked}
                            onCartItemsUnavailable={handleCartItemsUnavailable}
                            resetHint={
                                legalResetNotice
                                    ? 'Sipariş bilgileri değişti, lütfen sözleşmeleri yeniden onaylayın.'
                                    : null
                            }
                            hasError={Boolean(validationErrors.legalConsent)}
                        />

                        <div className="space-y-2">
                            <Button
                                type="submit"
                                disabled={
                                    loading ||
                                    redirecting ||
                                    isCalculatingCart ||
                                    Boolean(calculationError) ||
                                    isCartUnavailable ||
                                    hasInvalidCoupon ||
                                    isStoreOrdersBlocked ||
                                    !legalAccepted ||
                                    !effectiveLegalVersion
                                }
                                className="w-full bg-stone-900 hover:bg-amber-600 text-white h-14 text-lg font-medium shadow-lg disabled:cursor-not-allowed"
                            >
                                {redirecting ? (
                                    <>
                                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                        Ödeme sayfasına yönlendiriliyorsunuz…
                                    </>
                                ) : loading ? (
                                    <>
                                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                        İşleniyor...
                                    </>
                                ) : isCalculatingCart ? (
                                    <>
                                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                                        Tutar Güncelleniyor...
                                    </>
                                ) : displayTotal !== null ? (
                                    `Siparişi Tamamla - ${formatPrice(displayTotal)}`
                                ) : (
                                    'Siparişi Tamamla'
                                )}
                            </Button>
                            {!isStoreOrdersBlocked && !legalAccepted && (
                                <p className="text-center text-xs text-stone-500">
                                    Devam etmek için yukarıdaki Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesi onay kutusunu işaretlemelisiniz.
                                </p>
                            )}
                            {!isStoreOrdersBlocked && legalAccepted && !effectiveLegalVersion && (
                                <p className="text-center text-xs text-rose-600">
                                    Sözleşme sürümü yüklenemedi. Lütfen sözleşme metinlerini açın veya sayfayı yenileyin.
                                </p>
                            )}
                        </div>
                    </form>

                    {/* Sipariş Özeti Sağ */}
                    <div className="lg:w-[380px] flex-shrink-0">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-stone-100 sticky top-32">
                            <h2 className="text-lg font-semibold mb-4">Sipariş Özeti</h2>

                            <div className="space-y-4 max-h-64 overflow-y-auto mb-4">
                                {items.map(item => {
                                    const { unitPrice, lineTotal } = getLinePricing(item);
                                    return (
                                    <div key={item.id} className="flex gap-3">
                                        <div className="relative w-16 h-16 bg-stone-100 rounded-md overflow-hidden flex-shrink-0">
                                            <Image src={item.image} alt={item.name} fill className="object-cover" />
                                            <span className="absolute -top-1 -right-1 w-5 h-5 bg-amber-500 text-white text-xs rounded-full flex items-center justify-center">
                                                {item.quantity}
                                            </span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-medium text-sm truncate">{item.name}</p>
                                            <div className="flex items-center justify-between gap-2 text-sm">
                                                <span className="text-stone-500">{formatPrice(unitPrice)} x {item.quantity}</span>
                                                <span className="font-medium text-stone-800">{formatPrice(lineTotal)}</span>
                                            </div>
                                        </div>
                                    </div>
                                    );
                                })}
                            </div>

                            <div className="border-t border-stone-100 pt-4 space-y-2">
                                {calculationError && (
                                    <div role="alert" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-2">
                                        <p className="font-medium">{calculationError}</p>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={refreshCartCalculation}
                                            className="h-7 gap-1.5 border-rose-300 bg-white text-rose-700 hover:bg-rose-100"
                                        >
                                            <RefreshCw className="w-3 h-3" />
                                            Tekrar Dene
                                        </Button>
                                    </div>
                                )}
                                <div className="flex justify-between text-stone-600">
                                    <span>Ara Toplam</span>
                                    <span>{formatPrice(displaySubtotal)}</span>
                                </div>
                                {displayDiscount > 0 && (
                                    <div className="flex justify-between text-green-600">
                                        <span className="flex items-center gap-1">
                                            İndirim ({coupon?.code || cartSummary?.coupon?.code})
                                        </span>
                                        <span>-{formatPrice(displayDiscount)}</span>
                                    </div>
                                )}
                                {(cartSummary?.couponError || invalidatedCouponNotice) && (
                                    <div role="status" className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                                        <span>
                                            {cartSummary?.couponError
                                                ? `Kupon artık geçerli değil: ${cartSummary.couponError}`
                                                : invalidatedCouponNotice}
                                        </span>
                                        {coupon && (
                                            <button
                                                type="button"
                                                onClick={() => applyCoupon(null)}
                                                className="shrink-0 font-semibold underline hover:text-rose-900"
                                            >
                                                Kaldır
                                            </button>
                                        )}
                                    </div>
                                )}
                                <div className="flex justify-between text-stone-600">
                                    <span>Kargo</span>
                                    {isCalculatingCart ? (
                                        <span className="text-stone-400 text-sm">Hesaplanıyor...</span>
                                    ) : calculationError || displayShipping === null ? (
                                        <span className="text-rose-600 text-sm">Hesaplanamadı</span>
                                    ) : displayShipping === 0 ? (
                                        <span className="text-green-600 font-medium">Bedava</span>
                                    ) : (
                                        <span>{formatPrice(displayShipping)}</span>
                                    )}
                                </div>
                                <div className="pt-2 border-t border-stone-100 flex items-baseline justify-between gap-2">
                                    <div>
                                        <span className="font-bold">Toplam</span>
                                        <span className="ml-1.5 text-xs font-normal text-stone-500">(KDV dahil)</span>
                                    </div>
                                    <span className="font-bold text-xl text-amber-600">
                                        {isCalculatingCart
                                            ? 'Hesaplanıyor...'
                                            : calculationError || displayTotal === null
                                                ? '—'
                                                : formatPrice(displayTotal)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <Footer />
            {cancelPendingDialog}
        </div>
    );
}
