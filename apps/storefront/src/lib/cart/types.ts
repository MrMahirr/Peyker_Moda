import type { CartCalculationItem } from "@/lib/api";

export interface CartItem {
  id: string;
  productId: string;
  variantId: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
  maxStock?: number;
  variant?: string;
}

export interface CouponData {
  code: string;
  valid: boolean;
  discount: number;
  discountType: "percentage" | "fixed";
  message: string;
}

export type AddCartItemInput = Omit<CartItem, "quantity"> & {
  quantity?: number;
};

export interface CartContextValue {
  items: CartItem[];
  hydrated: boolean;
  addItem: (item: AddCartItemInput) => boolean;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number, maxStockOverride?: number) => void;
  syncServerItems: (serverItems: CartCalculationItem[]) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
  coupon: CouponData | null;
  applyCoupon: (coupon: CouponData | null) => void;
}
