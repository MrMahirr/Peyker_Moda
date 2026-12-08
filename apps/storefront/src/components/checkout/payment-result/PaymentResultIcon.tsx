"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Lock,
  XCircle,
} from "lucide-react";
import { paymentResultIconVariants } from "./constants";
import type { PaymentResultViewState } from "./types";

interface PaymentResultIconProps {
  viewState: PaymentResultViewState;
}

const ICON_CONTAINER_STYLES: Record<PaymentResultViewState, string> = {
  loading: "bg-amber-50 text-amber-600 ring-1 ring-amber-200",
  pending: "bg-amber-50 text-amber-600 ring-1 ring-amber-200",
  pending_timeout: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  paid: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200",
  failed: "bg-rose-50 text-rose-600 ring-1 ring-rose-200",
  cancelled: "bg-stone-100 text-stone-600 ring-1 ring-stone-200",
  unauthenticated: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  guest_lookup_required: "bg-stone-100 text-stone-600 ring-1 ring-stone-200",
  guest_session_expired: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  missing_order: "bg-stone-100 text-stone-600 ring-1 ring-stone-200",
  error: "bg-rose-50 text-rose-600 ring-1 ring-rose-200",
};

export function PaymentResultIcon({ viewState }: PaymentResultIconProps) {
  const shouldReduceMotion = useReducedMotion();

  const renderIcon = () => {
    switch (viewState) {
      case "loading":
      case "pending":
        return <Loader2 className="h-11 w-11 animate-spin" aria-hidden="true" />;
      case "pending_timeout":
      case "guest_session_expired":
        return <Clock className="h-11 w-11" aria-hidden="true" />;
      case "paid":
        return <CheckCircle2 className="h-11 w-11" aria-hidden="true" />;
      case "failed":
        return <XCircle className="h-11 w-11" aria-hidden="true" />;
      case "cancelled":
        return <Ban className="h-11 w-11" aria-hidden="true" />;
      case "unauthenticated":
        return <Lock className="h-10 w-10" aria-hidden="true" />;
      case "guest_lookup_required":
      case "missing_order":
        return <Info className="h-10 w-10" aria-hidden="true" />;
      case "error":
        return <AlertCircle className="h-11 w-11" aria-hidden="true" />;
    }
  };

  return (
    <motion.div
      key={viewState}
      variants={shouldReduceMotion ? undefined : paymentResultIconVariants}
      initial={shouldReduceMotion ? false : "hidden"}
      animate="visible"
      className={`mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full ${ICON_CONTAINER_STYLES[viewState]}`}
    >
      {renderIcon()}
    </motion.div>
  );
}
