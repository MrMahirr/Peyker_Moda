"use client";

import { useCallback, useEffect, useId, useRef } from "react";
import Link from "next/link";
import Script from "next/script";
import { LEGAL_LINKS } from "@/lib/site/siteConfig";

export interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleAccounts {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
      }) => void;
      renderButton: (
        parent: HTMLElement | null,
        options: Record<string, string | number>,
      ) => void;
    };
  };
}

type GoogleWindow = Window & { google?: GoogleAccounts };

interface GoogleSignInSectionProps {
  buttonText?: "signin_with" | "signup_with" | "continue_with";
  onCredential: (credential: string) => void | Promise<void>;
}

const DEFAULT_GOOGLE_CLIENT_ID =
  "336940869300-g5itv0o638k40fptbe3hctp6f5d7fdfd.apps.googleusercontent.com";

export function GoogleSignInSection({
  buttonText = "continue_with",
  onCredential,
}: GoogleSignInSectionProps) {
  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
  const containerId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  const initializeGoogle = useCallback(() => {
    if (!clientId || typeof window === "undefined") return;
    const google = (window as GoogleWindow).google;
    if (!google) return;

    try {
      google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          void onCredentialRef.current(response.credential);
        },
      });
      const container = containerRef.current;
      const measuredWidth = container?.clientWidth || 382;
      const width = Math.max(200, Math.min(measuredWidth, 400));
      google.accounts.id.renderButton(container, {
        theme: "outline",
        size: "large",
        width,
        logo_alignment: "center",
        text: buttonText,
        locale: "tr",
      });
    } catch (err) {
      console.error("Failed to initialize Google Auth:", err);
    }
  }, [buttonText, clientId]);

  useEffect(() => {
    if (
      clientId &&
      typeof window !== "undefined" &&
      (window as GoogleWindow).google
    ) {
      initializeGoogle();
    }
  }, [clientId, initializeGoogle]);

  return (
    <>
      <div className="mt-6 relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-stone-200" />
        </div>
        <div className="relative flex justify-center text-sm">
          <span className="bg-white px-4 text-stone-400">veya</span>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center gap-3">
        <div
          id={containerId}
          ref={containerRef}
          className="flex w-full max-w-[382px] justify-center"
        />
        <p className="max-w-[382px] text-center text-xs leading-relaxed text-stone-500">
          Google ile devam ederek{" "}
          <Link
            href={LEGAL_LINKS.KVKK}
            className="font-medium text-amber-800 underline decoration-amber-500/70 underline-offset-4 hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-sm"
          >
            KVKK Aydınlatma Metni&apos;ni
          </Link>{" "}
          okuduğunuzu kabul edersiniz.
        </p>
      </div>

      <Script
        src="https://accounts.google.com/gsi/client"
        onLoad={initializeGoogle}
        strategy="lazyOnload"
      />
    </>
  );
}
