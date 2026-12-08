"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Heart,
  Loader2,
  LogOut,
  MapPin,
  Package,
  Shield,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { EmailVerificationBanner } from "@/components/auth";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import AddressesContent from "@/components/profile/AddressesContent";
import FavoritesContent from "@/components/profile/FavoritesContent";
import OrdersContent from "@/components/profile/OrdersContent";
import SecurityContent from "@/components/profile/SecurityContent";
import ProtectedRoute from "@/components/shared/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { storeApi } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthProvider";

const menuItems = [
  { id: "profile", label: "Profil Bilgilerim", icon: User },
  { id: "orders", label: "Siparişlerim", icon: Package },
  { id: "favorites", label: "Favorilerim", icon: Heart },
  { id: "addresses", label: "Adres Bilgilerim", icon: MapPin },
  { id: "security", label: "Güvenlik", icon: Shield },
] as const;

type ProfileTab = (typeof menuItems)[number]["id"];

const isProfileTab = (value: string | null): value is ProfileTab => {
  return menuItems.some((item) => item.id === value);
};

function ProfileContentBody() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { customer, logout, refreshCustomer, updateCustomer } = useAuth();

  const requestedTab = searchParams.get("tab");
  const activeTab: ProfileTab = isProfileTab(requestedTab)
    ? requestedTab
    : "profile";

  const [profileLoading, setProfileLoading] = useState(!customer);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    firstName: customer?.firstName || "",
    lastName: customer?.lastName || "",
    phone: customer?.phone || "",
    marketingConsent: Boolean(customer?.marketingConsent),
  });

  useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      try {
        const currentUser = await refreshCustomer();
        if (!isMounted) return;

        if (currentUser) {
          setFormData({
            firstName: currentUser.firstName || "",
            lastName: currentUser.lastName || "",
            phone: currentUser.phone || "",
            marketingConsent: Boolean(currentUser.marketingConsent),
          });
          setProfileError(null);
        }
      } catch (error) {
        if (!isMounted) return;
        setProfileError(
          error instanceof Error ? error.message : "Profil bilgileri alınamadı.",
        );
      } finally {
        if (isMounted) {
          setProfileLoading(false);
        }
      }
    };

    void loadProfile();

    return () => {
      isMounted = false;
    };
  }, [refreshCustomer]);

  const initials = useMemo(() => {
    const first = customer?.firstName?.trim().charAt(0) || "";
    const last = customer?.lastName?.trim().charAt(0) || "";
    return `${first}${last}`.toUpperCase() || "P";
  }, [customer]);

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const selectTab = (tab: ProfileTab) => {
    router.push(`/profil?tab=${tab}`);
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setProfileError(null);
    try {
      const updatedUser = await storeApi.updateProfile({
        firstName: formData.firstName,
        lastName: formData.lastName,
        phone: formData.phone,
        marketingConsent: formData.marketingConsent,
      });
      updateCustomer(updatedUser);
      setFormData({
        firstName: updatedUser.firstName || formData.firstName,
        lastName: updatedUser.lastName || formData.lastName,
        phone: updatedUser.phone || formData.phone,
        marketingConsent:
          typeof updatedUser.marketingConsent === "boolean"
            ? updatedUser.marketingConsent
            : formData.marketingConsent,
      });
      toast.success("Profil bilgileriniz başarıyla güncellendi.");
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Profil güncellenirken bir hata oluştu.";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900 selection:bg-amber-200">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-24 outline-none md:px-8 md:py-32"
      >
        <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
          <aside className="flex-shrink-0 lg:w-72">
            <div className="sticky top-32 overflow-hidden rounded-xl border border-stone-100 bg-white shadow-sm">
              <div className="border-b border-stone-100 bg-stone-50/50 p-6 text-center">
                <div className="relative mx-auto mb-3 h-20 w-20">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-white bg-stone-900 font-serif text-2xl font-bold text-white shadow-md">
                    {initials}
                  </div>
                </div>
                <h2 className="font-serif text-lg font-bold">
                  {customer?.firstName || "Kullanıcı"}{" "}
                  {customer?.lastName || ""}
                </h2>
                <p className="text-xs text-stone-500">
                  {customer?.email || ""}
                </p>
              </div>

              <nav aria-label="Profil menüsü" className="p-2">
                {menuItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={activeTab === item.id ? "page" : undefined}
                    onClick={() => selectTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-all ${
                      activeTab === item.id
                        ? "bg-stone-900 text-white shadow-md"
                        : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                    }`}
                  >
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </button>
                ))}
                <div className="mx-2 my-2 border-t border-stone-100" />
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Çıkış Yap
                </button>
              </nav>
            </div>
          </aside>

          <div className="flex-1">
            <EmailVerificationBanner variant="profile" />

            {activeTab === "profile" && profileLoading && (
              <div className="flex h-64 items-center justify-center rounded-xl border border-stone-100 bg-white">
                <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
              </div>
            )}

            {activeTab === "profile" && !profileLoading && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-stone-100 bg-white p-6 shadow-sm md:p-8"
              >
                <div className="mb-6">
                  <h2 className="font-serif text-2xl font-bold text-stone-900">
                    Profil Bilgilerim
                  </h2>
                  <p className="mt-1 text-sm text-stone-500">
                    Hesabınıza kayıtlı müşteri bilgileri.
                  </p>
                </div>

                <Separator className="mb-8" />

                {profileError && (
                  <div
                    role="alert"
                    className="mb-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600"
                  >
                    {profileError}
                  </div>
                )}

                <form onSubmit={handleProfileUpdate}>
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="firstName">Ad</Label>
                      <Input
                        id="firstName"
                        autoComplete="given-name"
                        value={formData.firstName}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            firstName: e.target.value,
                          })
                        }
                        className="border-stone-200"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName">Soyad</Label>
                      <Input
                        id="lastName"
                        autoComplete="family-name"
                        value={formData.lastName}
                        onChange={(e) =>
                          setFormData({ ...formData, lastName: e.target.value })
                        }
                        className="border-stone-200"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">E-posta Adresi</Label>
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        value={customer?.email || ""}
                        readOnly
                        className="cursor-not-allowed border-stone-200 bg-stone-50"
                        title="E-posta adresi değiştirilemez"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone">Telefon Numarası</Label>
                      <Input
                        id="phone"
                        type="tel"
                        autoComplete="tel"
                        value={formData.phone}
                        onChange={(e) =>
                          setFormData({ ...formData, phone: e.target.value })
                        }
                        className="border-stone-200"
                      />
                    </div>
                  </div>

                  <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50/70 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <Label
                          htmlFor="profile-marketing-consent"
                          className="text-sm font-semibold text-stone-900"
                        >
                          Ticari Elektronik İleti İzni
                        </Label>
                        <p className="text-xs leading-relaxed text-stone-600">
                          Kampanya, indirim ve yeni koleksiyon duyurularından
                          e-posta/SMS ile haberdar olmak istiyorum. 6563 sayılı
                          ETK uyarınca bu izni dilediğiniz zaman geri
                          çekebilirsiniz.
                        </p>
                      </div>

                      <button
                        id="profile-marketing-consent"
                        type="button"
                        role="switch"
                        aria-checked={formData.marketingConsent}
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            marketingConsent: !prev.marketingConsent,
                          }))
                        }
                        className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 ${
                          formData.marketingConsent
                            ? "border-stone-900 bg-stone-900"
                            : "border-stone-300 bg-stone-200"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                            formData.marketingConsent
                              ? "translate-x-5"
                              : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="mt-8 flex justify-end">
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="min-w-[120px] bg-stone-900 text-white hover:bg-amber-600"
                    >
                      {isSaving ? (
                        <Loader2
                          className="mr-2 h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : null}
                      {isSaving ? "Kaydediliyor" : "Değişiklikleri Kaydet"}
                    </Button>
                  </div>
                </form>
              </motion.div>
            )}

            {activeTab === "orders" && <OrdersContent />}
            {activeTab === "favorites" && <FavoritesContent />}
            {activeTab === "addresses" && <AddressesContent />}
            {activeTab === "security" && <SecurityContent />}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function ProfilePageContent() {
  return (
    <ProtectedRoute>
      <ProfileContentBody />
    </ProtectedRoute>
  );
}
