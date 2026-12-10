import { formatTime } from '@/utils/date';
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DollarSign, LogIn, LogOut, Loader2, Calculator } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency } from "@/utils/formatters";
import { posService } from "../services/pos.service";
import type { PosSession } from "../services/pos.service";

interface CashDrawerProps {
  onSessionChange?: () => void;
}

const toFiniteNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const CashDrawer = ({ onSessionChange }: CashDrawerProps = {}) => {
  const [session, setSession] = useState<PosSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [openingBalance, setOpeningBalance] = useState("");
  const [closingBalance, setClosingBalance] = useState("");

  useEffect(() => {
    let isMounted = true;

    const fetchSession = async () => {
      try {
        const current = await posService.getCurrentSession();
        if (isMounted) {
          setSession(current);
        }
      } catch (err) {
        console.error("Session fetch error:", err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void fetchSession();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleOpen = async () => {
    const amount = parseFloat(openingBalance);
    if (isNaN(amount) || amount < 0) {
      toast.error("Geçerli bir tutar giriniz");
      return;
    }
    try {
      const newSession = await posService.openSession(amount);
      setSession(newSession);
      setOpeningBalance("");
      toast.success("Kasa açıldı");
      onSessionChange?.();
    } catch (err) {
      console.error("Open session error:", err);
      toast.error("Kasa açılamadı");
    }
  };

  const handleClose = async () => {
    const amount = parseFloat(closingBalance);
    if (isNaN(amount) || amount < 0) {
      toast.error("Geçerli bir tutar giriniz");
      return;
    }
    try {
      const closed = await posService.closeSession(amount);
      setSession(null);
      setClosingBalance("");
      toast.success(
        `Kasa kapatıldı. Fark: ${formatCurrency(toFiniteNumber(closed.difference) ?? 0)}`,
      );
      onSessionChange?.();
    } catch (err) {
      console.error("Close session error:", err);
      toast.error("Kasa kapatılamadı");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-56 gap-3 py-8">
        <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
        <p className="text-sm font-medium text-zinc-500">
          Kasa bilgisi yükleniyor...
        </p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="w-full max-w-md mx-auto space-y-5">
        <div className="text-center">
          <div className="p-3.5 bg-emerald-50 rounded-2xl inline-flex items-center justify-center mb-3">
            <LogIn className="h-7 w-7 text-emerald-600" />
          </div>
          <h3 className="text-lg font-bold text-zinc-900">Kasa Aç</h3>
          <p className="text-sm text-zinc-500 mt-1">
            Vardiyayı başlatmak için açılış bakiyesini girin.
          </p>
        </div>

        <div className="space-y-3.5">
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            icon={<DollarSign className="h-4 w-4" />}
            placeholder="Açılış bakiyesi (₺)"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                void handleOpen();
              }
            }}
            className="h-12 bg-white border-zinc-200/80 rounded-xl text-base sm:text-[15px] font-semibold tabular-nums"
          />
          <Button
            type="button"
            onClick={handleOpen}
            className="w-full h-12 font-bold text-sm sm:text-[15px] justify-center rounded-xl shadow-sm"
          >
            Kasayı Aç
          </Button>
        </div>
      </div>
    );
  }

  const openingBalanceAmount = toFiniteNumber(session.openingBalance) ?? 0;
  const totalSalesAmount = toFiniteNumber(session.totalSales) ?? 0;
  const cashSales = toFiniteNumber(session.cashSales);
  const cashRefunds = toFiniteNumber(session.cashRefunds);
  const expectedBalance = toFiniteNumber(session.expectedBalance);
  const hasCashBreakdown =
    cashSales !== undefined ||
    cashRefunds !== undefined ||
    expectedBalance !== undefined;

  return (
    <div className="w-full max-w-lg mx-auto space-y-4 sm:space-y-5">
      {/* Active Session Metrics */}
      <div className="bg-zinc-50 border border-zinc-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200/70">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-zinc-700">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-500"
            />
            Aktif Kasa
          </span>
          <span className="text-xs font-medium text-zinc-500 tabular-nums">
            Açılış: {formatTime(session.openedAt)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-white border border-zinc-200/70 p-3.5">
            <p className="text-xs font-semibold text-zinc-500">
              Açılış Bakiyesi
            </p>
            <p className="text-lg font-black text-zinc-900 mt-1 tabular-nums">
              {formatCurrency(openingBalanceAmount)}
            </p>
          </div>

          <div className="rounded-xl bg-white border border-zinc-200/70 p-3.5">
            <p className="text-xs font-semibold text-zinc-500">Toplam Satış</p>
            <p className="text-lg font-black text-emerald-600 mt-1 tabular-nums">
              {formatCurrency(totalSalesAmount)}
            </p>
          </div>

          <div className="rounded-xl bg-white border border-zinc-200/70 p-3.5">
            <p className="text-xs font-semibold text-zinc-500">İşlem Sayısı</p>
            <p className="text-lg font-black text-zinc-900 mt-1 tabular-nums">
              {session.totalTransactions || 0}
            </p>
          </div>
        </div>

        {hasCashBreakdown && (
          <div className="rounded-xl bg-white border border-zinc-200/70 p-3.5 space-y-2">
            {cashSales !== undefined && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-zinc-500">Nakit satış</span>
                <span className="font-bold text-emerald-600 tabular-nums">
                  {formatCurrency(cashSales)}
                </span>
              </div>
            )}

            {cashRefunds !== undefined && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-zinc-500">Nakit iade</span>
                <span className="font-bold text-rose-600 tabular-nums">
                  {cashRefunds > 0
                    ? `-${formatCurrency(cashRefunds)}`
                    : formatCurrency(0)}
                </span>
              </div>
            )}

            {expectedBalance !== undefined && (
              <div className="flex items-center justify-between pt-2 border-t border-zinc-200/70">
                <span className="text-sm font-bold text-zinc-900">
                  Beklenen nakit
                </span>
                <span className="text-lg font-black text-zinc-900 tabular-nums">
                  {formatCurrency(expectedBalance)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Close Register Section */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-red-50 rounded-xl border border-red-100 shrink-0">
            <LogOut className="h-5 w-5 text-red-600" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-zinc-900 text-sm sm:text-base">
              Kasa Kapat
            </h3>
            <p className="text-xs text-zinc-500">
              Kasadaki nakit tutarı sayın ve girin.
            </p>
          </div>
        </div>

        <Input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          icon={<Calculator className="h-4 w-4" />}
          placeholder="Kapanış bakiyesi (₺)"
          value={closingBalance}
          onChange={(e) => setClosingBalance(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              void handleClose();
            }
          }}
          className="h-12 bg-white border-zinc-200/80 rounded-xl text-base sm:text-[15px] font-semibold tabular-nums"
        />

        <Button
          type="button"
          onClick={handleClose}
          className="w-full h-12 font-bold text-sm sm:text-[15px] justify-center bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-sm"
        >
          Kasayı Kapat
        </Button>
      </div>
    </div>
  );
};
