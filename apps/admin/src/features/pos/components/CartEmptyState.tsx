import { ShoppingCart } from "lucide-react";

export const CartEmptyState = () => {
  return (
    <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4 py-8">
      <div className="w-14 h-14 bg-zinc-100 rounded-2xl flex items-center justify-center mb-3.5 border border-zinc-200/70">
        <ShoppingCart className="h-6 w-6 text-zinc-400" />
      </div>
      <p className="text-sm font-semibold text-zinc-700 mb-1">Sepetiniz boş</p>
      <p className="text-xs text-zinc-500 font-medium max-w-[220px] leading-relaxed">
        Satış başlatmak için ürün listesinden seçim yapın veya barkod okutun.
      </p>
    </div>
  );
};
