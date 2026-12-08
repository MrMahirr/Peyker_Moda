import {
  subscribeAuthChange,
  type AuthChangeEventType,
} from "@/lib/auth/authEvents";
import {
  CART_STORAGE_KEY,
  clearCartStorage,
  COUPON_STORAGE_KEY,
  readCartItemsWithMigration,
  readCoupon,
  writeCartItems,
  writeCoupon,
} from "./storage";
import type { CartItem, CouponData } from "./types";

export interface CartStoreSnapshot {
  items: CartItem[];
  coupon: CouponData | null;
  hydrated: boolean;
}

const SERVER_SNAPSHOT: CartStoreSnapshot = Object.freeze({
  items: [],
  coupon: null,
  hydrated: false,
});

type Listener = () => void;

const listeners = new Set<Listener>();
let clientSnapshot: CartStoreSnapshot | null = null;
let pendingDroppedLegacyCount = 0;
let windowListenersAttached = false;
let unsubscribeAuth: (() => void) | null = null;

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

function loadFromStorage(trackMigration = false): CartStoreSnapshot {
  const { items, droppedLegacyCount } = readCartItemsWithMigration();
  if (trackMigration && droppedLegacyCount > 0) {
    pendingDroppedLegacyCount += droppedLegacyCount;
  }
  const coupon = readCoupon();
  return {
    items,
    coupon,
    hydrated: true,
  };
}

function ensureInitialized(): CartStoreSnapshot {
  if (typeof window === "undefined") {
    return SERVER_SNAPSHOT;
  }
  if (!clientSnapshot) {
    clientSnapshot = loadFromStorage(true);
  }
  return clientSnapshot;
}

function handleStorageEvent(event: StorageEvent): void {
  if (
    event.key !== CART_STORAGE_KEY &&
    event.key !== COUPON_STORAGE_KEY &&
    event.key !== null
  ) {
    return;
  }

  clientSnapshot = loadFromStorage(false);
  notifyListeners();
}

function handleAuthEvent(type: AuthChangeEventType): void {
  if (type !== "logout") return;
  clearCartStorage();
  clientSnapshot = {
    items: [],
    coupon: null,
    hydrated: true,
  };
  notifyListeners();
}

function attachGlobalListeners(): void {
  if (typeof window === "undefined" || windowListenersAttached) return;
  windowListenersAttached = true;
  window.addEventListener("storage", handleStorageEvent);
  unsubscribeAuth = subscribeAuthChange(handleAuthEvent);
}

function detachGlobalListenersIfIdle(): void {
  if (listeners.size > 0 || !windowListenersAttached) return;
  windowListenersAttached = false;
  if (typeof window !== "undefined") {
    window.removeEventListener("storage", handleStorageEvent);
  }
  unsubscribeAuth?.();
  unsubscribeAuth = null;
}

export function subscribeCartStore(listener: Listener): () => void {
  listeners.add(listener);
  attachGlobalListeners();

  return () => {
    listeners.delete(listener);
    detachGlobalListenersIfIdle();
  };
}

export function getCartServerSnapshot(): CartStoreSnapshot {
  return SERVER_SNAPSHOT;
}

export function getCartClientSnapshot(): CartStoreSnapshot {
  return ensureInitialized();
}

export function consumeDroppedLegacyCartCount(): number {
  const count = pendingDroppedLegacyCount;
  pendingDroppedLegacyCount = 0;
  return count;
}

export function mutateCartItems(
  updater: (currentItems: CartItem[]) => CartItem[],
): void {
  if (typeof window === "undefined") return;
  // Re-read latest persisted items before mutating to prevent stale cross-tab overwrites.
  const latest = loadFromStorage(false);
  const nextItems = updater(latest.items);

  if (nextItems === latest.items && clientSnapshot) {
    return;
  }

  writeCartItems(nextItems);
  clientSnapshot = {
    items: nextItems,
    coupon: latest.coupon,
    hydrated: true,
  };
  notifyListeners();
}

export function setCartCoupon(coupon: CouponData | null): void {
  if (typeof window === "undefined") return;
  const latest = loadFromStorage(false);
  writeCoupon(coupon);
  clientSnapshot = {
    items: latest.items,
    coupon,
    hydrated: true,
  };
  notifyListeners();
}

export function clearCartStore(): void {
  if (typeof window === "undefined") return;
  clearCartStorage();
  clientSnapshot = {
    items: [],
    coupon: null,
    hydrated: true,
  };
  notifyListeners();
}
