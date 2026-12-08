import { CheckCircle, RotateCcw } from "lucide-react";
import { ORDER_PROGRESS_STEPS } from "@/lib/orders/orderStatus";
import { OrderStatus } from "./types";

interface OrderStatusStepperProps {
  currentStep: number;
  status: OrderStatus;
}

export function OrderStatusStepper({
  currentStep,
  status,
}: OrderStatusStepperProps) {
  if (status === "cancelled") {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
        Sipariş İptal Edildi
      </div>
    );
  }

  if (status === "unknown") {
    return (
      <div className="rounded-lg border border-stone-200 bg-stone-100 px-3 py-2 text-sm font-medium text-stone-600">
        Durum bilinmiyor
      </div>
    );
  }

  const clampedStep = Math.max(
    0,
    Math.min(currentStep, ORDER_PROGRESS_STEPS.length - 1),
  );
  const progressPercentage =
    ORDER_PROGRESS_STEPS.length > 1
      ? (clampedStep / (ORDER_PROGRESS_STEPS.length - 1)) * 100
      : 0;

  return (
    <div className="space-y-3">
      {status === "returned" && (
        <div className="inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-700">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sipariş İade Edildi</span>
        </div>
      )}

      <div className="relative hidden w-full py-4 sm:block">
        <div className="absolute left-0 top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-stone-100" />
        <div
          className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-stone-900 transition-all duration-500"
          style={{ width: `${progressPercentage}%` }}
        />

        <div className="relative flex justify-between">
          {ORDER_PROGRESS_STEPS.map((step, index) => {
            const isCompleted = index <= clampedStep;
            const isCurrent = index === clampedStep;

            return (
              <div
                key={step.status}
                className="flex flex-col items-center gap-2 bg-white px-2"
              >
                <div
                  className={`h-4 w-4 rounded-full border-2 transition-colors ${
                    isCompleted
                      ? "border-stone-900 bg-stone-900"
                      : "border-stone-200 bg-white"
                  }`}
                >
                  {isCompleted && (
                    <CheckCircle
                      className="h-full w-full p-[1px] text-white"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <span
                  className={`text-xs font-medium ${
                    isCurrent ? "text-stone-900" : "text-stone-500"
                  }`}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
