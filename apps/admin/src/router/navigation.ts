export interface NavChildItem {
  title: string;
  path: string;
  allowedRoles?: string[];
}

export interface NavItem {
  title: string;
  path: string;
  icon: string;
  allowedRoles?: string[];
  children?: NavChildItem[];
}

export const navigation: NavItem[] = [
  {
    title: "Dashboard",
    path: "/",
    icon: "dashboard",
  },
  {
    title: "Personel",
    path: "/staff",
    icon: "users",
    allowedRoles: ["admin"],
  },
  {
    title: "Katalog",
    path: "/catalog",
    icon: "shirt",
    allowedRoles: ["admin", "manager"],
    children: [
      { title: "Ürünler", path: "/catalog" },
      { title: "Kategoriler", path: "/catalog/categories" },
      { title: "Koleksiyonlar", path: "/catalog/collections" },
      { title: "Yeni Ürün", path: "/catalog/new" },
    ],
  },
  {
    title: "Satış",
    path: "/sales",
    icon: "package",
    children: [
      { title: "Siparişler", path: "/sales/orders" },
      { title: "İade Talepleri", path: "/returns" },
      {
        title: "İade Onayları",
        path: "/sales/returns/approvals",
        allowedRoles: ["admin", "manager"],
      },
      {
        title: "Ödeme İadeleri",
        path: "/sales/payment-refunds",
        allowedRoles: ["admin", "manager"],
      },
    ],
  },
  {
    title: "Müşteriler",
    path: "/crm",
    icon: "user-check",
  },
  {
    title: "Muhasebe",
    path: "/accounting",
    icon: "banknote",
    allowedRoles: ["admin", "manager"],
  },
  {
    title: "Analiz & İstatistik",
    path: "/reports",
    icon: "bar-chart-2",
    allowedRoles: ["admin", "manager"],
  },
  {
    title: "Pazarlama",
    path: "/marketing",
    icon: "megaphone",
    allowedRoles: ["admin", "manager"],
    children: [
      { title: "Kampanyalar", path: "/marketing/campaigns" },
      { title: "Fiyat Listeleri", path: "/marketing/price-lists" },
      { title: "Toplu Mesaj", path: "/marketing/bulk-messages" },
    ],
  },

  {
    title: "Kargo & Lojistik",
    path: "/shipping",
    icon: "truck",
    allowedRoles: ["admin", "manager"],
  },
  {
    title: "Tedarikçiler",
    path: "/suppliers",
    icon: "building",
    allowedRoles: ["admin", "manager"],
  },
  {
    title: "CMS (İçerik)",
    path: "/cms",
    icon: "file-text",
    allowedRoles: ["admin", "manager"],
  },
  {
    title: "Ayarlar",
    path: "/settings",
    icon: "settings",
    children: [
      { title: "Genel", path: "/settings/general", allowedRoles: ["admin"] },
      { title: "Fiş/Yazıcı", path: "/settings/printer", allowedRoles: ["admin"] },
      { title: "Profilim", path: "/settings/profile" },
    ],
  },
];
