"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";

export function ModuleDisabledNotice() {
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get("module_disabled") === "1") {
      toast.error("This module is currently disabled. Enable it in Settings → Modules.", { duration: 5000 });
    }
  }, [searchParams]);

  return null;
}
