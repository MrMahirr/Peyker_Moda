import { Package, ShoppingBag, Users } from 'lucide-react';
import type { GlobalSearchResult } from './useGlobalSearch';

interface SearchResultListProps {
  results: GlobalSearchResult | null;
  hasResults: boolean;
  onSelect: (path: string) => void;
}

export const SearchResultList = ({ results, hasResults, onSelect }: SearchResultListProps) => {
  if (!hasResults) {
    return (
      <div className="p-4 text-center text-sm font-medium text-zinc-500">
        Sonuç bulunamadı
      </div>
    );
  }

  return (
    <div className="py-2">
      {results && results.products.length > 0 && (
        <div className="mb-2">
          <h3 className="px-3 py-1 text-[11px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5" /> Ürünler
          </h3>
          {results.products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(`/catalog/${p.id}`)}
              className="w-full text-left px-3 py-2.5 hover:bg-zinc-50 flex items-center justify-between group transition-colors"
            >
              <div className="flex flex-col min-w-0">
                <span className="text-[13px] font-bold text-zinc-900 group-hover:text-primary transition-colors truncate">
                  {p.name}
                </span>
                <span className="text-[11px] font-medium text-zinc-500">SKU: {p.sku}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {results && results.orders.length > 0 && (
        <div className="mb-2">
          <h3 className="px-3 py-1 text-[11px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5 border-t border-zinc-100 pt-3">
            <ShoppingBag className="w-3.5 h-3.5" /> Siparişler
          </h3>
          {results.orders.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => onSelect(`/sales/orders/${o.id}`)}
              className="w-full text-left px-3 py-2.5 hover:bg-zinc-50 flex flex-col transition-colors group"
            >
              <span className="text-[13px] font-bold text-zinc-900 group-hover:text-primary transition-colors">
                {o.orderNumber}
              </span>
              <span className="text-[11px] font-medium text-zinc-500">
                {o.customer
                  ? `${o.customer.firstName ?? ''} ${o.customer.lastName ?? ''}`.trim() || 'Kayıtsız Müşteri'
                  : 'Kayıtsız Müşteri'}
              </span>
            </button>
          ))}
        </div>
      )}

      {results && results.customers.length > 0 && (
        <div>
          <h3 className="px-3 py-1 text-[11px] font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5 border-t border-zinc-100 pt-3">
            <Users className="w-3.5 h-3.5" /> Müşteriler
          </h3>
          {results.customers.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect(`/crm/${c.id}`)}
              className="w-full text-left px-3 py-2.5 hover:bg-zinc-50 flex flex-col transition-colors group"
            >
              <span className="text-[13px] font-bold text-zinc-900 group-hover:text-primary transition-colors">
                {c.firstName} {c.lastName}
              </span>
              <span className="text-[11px] font-medium text-zinc-500">
                {c.phone || c.email || 'İletişim bilgisi yok'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
