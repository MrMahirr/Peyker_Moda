"use client";

import type * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";

interface EmptyFavoritesStateProps {
  headingRef?: React.Ref<HTMLHeadingElement>;
}

export function EmptyFavoritesState({ headingRef }: EmptyFavoritesStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <EmptyState
        variant="card"
        headingRef={headingRef}
        icon={<Heart className="h-8 w-8 text-stone-300" />}
        title="Henüz favoriniz yok"
        description="Beğendiğiniz ürünleri favorilere ekleyerek daha sonra kolayca ulaşabilirsiniz."
        action={
          <Button
            asChild
            className="min-h-[44px] bg-stone-900 text-white hover:bg-amber-600"
          >
            <Link href="/">Ürünleri Keşfet</Link>
          </Button>
        }
      />
    </motion.div>
  );
}
