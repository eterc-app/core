"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
} from "@/components/ui/sheet";
import { useWidgetState } from "./widget-state";

export function WidgetOverlay({
  id,
  title,
  trigger,
  placement,
  children,
}: {
  id: string;
  title: string;
  trigger?: string;
  placement?: string;
  children: ReactNode;
}) {
  const { overlay, openOverlay, closeOverlay } = useWidgetState();
  return (
    <>
      {trigger && placement !== "navbar" ? (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => openOverlay(id)}
        >
          {trigger}
        </Button>
      ) : null}
      <Sheet
        open={overlay === id}
        onOpenChange={(open) => {
          if (!open) closeOverlay();
        }}
      >
        <SheetContent>
          <SheetHeader>
            <DialogTitle>{title}</DialogTitle>
          </SheetHeader>
          <SheetBody className="grid gap-4">{children}</SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}
