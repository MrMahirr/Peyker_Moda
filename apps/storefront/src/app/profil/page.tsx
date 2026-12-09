import { Suspense } from "react";
import { buildPageMetadata } from "@/lib/seo/pageMetadata";
import ProfilePageContent from "./ProfilePageContent";

export const metadata = buildPageMetadata({
  title: "Hesabım",
  path: "/profil",
  noindex: true,
});

export default function ProfilePage() {
  return (
    <Suspense fallback={null}>
      <ProfilePageContent />
    </Suspense>
  );
}
