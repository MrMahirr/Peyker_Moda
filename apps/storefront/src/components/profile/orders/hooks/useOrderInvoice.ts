import { useState } from "react";
import { toast } from "sonner";
import { storeApi } from "@/lib/api";

export function useOrderInvoice(orderId: string, orderNumber?: string) {
  const [loading, setLoading] = useState(false);

  const downloadInvoice = async () => {
    setLoading(true);

    try {
      const result = await storeApi.downloadInvoicePdf(orderId, orderNumber);
      if (!result) {
        return;
      }

      const objectUrl = URL.createObjectURL(result.blob);
      try {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = result.filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Fatura indirilirken bir hata oluştu.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return { loading, downloadInvoice };
}
