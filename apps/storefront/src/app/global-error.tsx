"use client";

import { useEffect } from "react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Storefront global error:", error);
  }, [error]);

  return (
    <html lang="tr">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#fafaf9",
          color: "#1c1917",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          WebkitFontSmoothing: "antialiased",
        }}
      >
        <header
          style={{
            borderBottom: "1px solid #e7e5e4",
            backgroundColor: "#ffffff",
            padding: "24px 16px",
            textAlign: "center",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontSize: "18px",
              fontWeight: 700,
              letterSpacing: "0.22em",
              color: "#1c1917",
              textDecoration: "none",
            }}
          >
            PEYKER MODA
          </a>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "48px 16px",
            outline: "none",
          }}
        >
          <div
            role="alert"
            style={{
              width: "100%",
              maxWidth: "480px",
              borderRadius: "24px",
              border: "1px solid #e7e5e4",
              backgroundColor: "#ffffff",
              padding: "44px 32px",
              textAlign: "center",
              boxShadow: "0 1px 3px rgba(28, 25, 23, 0.06)",
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "9999px",
                backgroundColor: "#fff1f2",
                color: "#e11d48",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "24px",
                fontWeight: 700,
                marginBottom: "20px",
              }}
            >
              !
            </div>

            <h1
              style={{
                margin: "0 0 12px",
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: "28px",
                lineHeight: 1.25,
                fontWeight: 700,
                color: "#1c1917",
              }}
            >
              Geçici bir sorun oluştu
            </h1>

            <p
              style={{
                margin: "0 auto",
                maxWidth: "380px",
                fontSize: "15px",
                lineHeight: 1.65,
                color: "#57534e",
              }}
            >
              Sayfa şu anda görüntülenemiyor. Yeniden deneyebilir veya ana
              sayfaya dönebilirsiniz.
            </p>

            <div
              style={{
                marginTop: "32px",
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: "12px",
              }}
            >
              <button
                type="button"
                onClick={() => reset()}
                style={{
                  minHeight: "44px",
                  padding: "0 24px",
                  borderRadius: "10px",
                  border: "none",
                  backgroundColor: "#1c1917",
                  color: "#ffffff",
                  fontSize: "14px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Tekrar dene
              </button>

              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a
                href="/"
                style={{
                  minHeight: "44px",
                  padding: "0 24px",
                  borderRadius: "10px",
                  border: "1px solid #d6d3d1",
                  backgroundColor: "#ffffff",
                  color: "#292524",
                  fontSize: "14px",
                  fontWeight: 500,
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                Ana Sayfaya Dön
              </a>
            </div>

            {error.digest && (
              <p
                style={{
                  marginTop: "28px",
                  paddingTop: "20px",
                  borderTop: "1px solid #f5f5f4",
                  fontSize: "12px",
                  color: "#78716c",
                }}
              >
                Referans kodu:{" "}
                <code
                  style={{
                    backgroundColor: "#f5f5f4",
                    color: "#57534e",
                    padding: "2px 8px",
                    borderRadius: "6px",
                    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  }}
                >
                  {error.digest}
                </code>
              </p>
            )}
          </div>
        </main>
      </body>
    </html>
  );
}
