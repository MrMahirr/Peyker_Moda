import { LockKeyhole, LogIn } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface PosSessionBlockerProps {
  onOpenSession: () => void;
}

export const PosSessionBlocker = ({ onOpenSession }: PosSessionBlockerProps) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-30 flex items-center justify-center bg-zinc-950/55 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 text-center shadow-2xl space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-600">
          <LockKeyhole className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-black tracking-tight text-zinc-900">
            Açık Kasa Oturumu Yok
          </h2>
          <p className="text-sm font-medium text-zinc-500 leading-relaxed">
            POS ekranında satış, değişim ve kasa işlemi yapabilmek için önce
            kasa oturumu açmalısınız.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={onOpenSession}
          icon={<LogIn className="h-4 w-4" />}
          className="w-full h-12 rounded-xl font-bold shadow-md"
        >
          Kasa Oturumu Aç
        </Button>
      </div>
    </div>
  );
};
