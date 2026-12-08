import { toast } from "sonner";

const getProductName = (name?: string) => name || "Ürün";

export const favoriteMessages = {
  loginRequired() {
    toast.error("Favorilere eklemek için giriş yapmalısınız.");
  },

  added(name?: string) {
    toast.success(`${getProductName(name)} favorilere eklendi!`);
  },

  removed(name?: string) {
    toast.info(`${getProductName(name)} favorilerden çıkarıldı.`);
  },

  addFailed() {
    toast.error("Favorilere eklenirken bir hata oluştu.");
  },

  removeFailed() {
    toast.error("Favorilerden çıkarılırken bir hata oluştu.");
  },
};
