"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button
      size="sm"
      variant="outline"
      className="no-print"
      onClick={() => window.print()}
    >
      <Printer className="size-4" />
      Print
    </Button>
  );
}
