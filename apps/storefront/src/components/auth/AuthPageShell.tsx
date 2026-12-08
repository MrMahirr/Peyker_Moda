"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";
import { cn } from "@/lib/utils";

interface AuthPageShellProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  maxWidth?: "md" | "lg";
  children: ReactNode;
}

export function AuthPageShell({
  title,
  subtitle,
  icon,
  maxWidth = "md",
  children,
}: AuthPageShellProps) {
  return (
    <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
      <Header />

      <main
        id="main-content"
        tabIndex={-1}
        className="container mx-auto px-4 py-24 outline-none md:py-32"
      >
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn("mx-auto", maxWidth === "lg" ? "max-w-lg" : "max-w-md")}
        >
          <div className="rounded-2xl border border-stone-100 bg-white p-8 shadow-lg">
            <div className="mb-8 text-center">
              {icon && (
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                  {icon}
                </div>
              )}
              <h1 className="mb-2 font-serif text-3xl font-bold text-stone-900">
                {title}
              </h1>
              {subtitle && <p className="text-stone-500">{subtitle}</p>}
            </div>

            {children}
          </div>
        </motion.div>
      </main>

      <Footer />
    </div>
  );
}
