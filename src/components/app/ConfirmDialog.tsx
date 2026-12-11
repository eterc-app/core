"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
} from "@/components/ui/sheet";

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "destructive" | "default";
}

export type ConfirmPresentation = "dialog" | "drawer";

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

/**
 * Promise-based destructive confirmation. Render the returned `dialog` once in
 * the page and `await confirm({...})` before running a destructive action.
 *
 * Every confirmation is a right-side sheet. The header close control cancels;
 * the sheet body carries the single confirm action.
 */
export function useConfirm() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...options, resolve });
      }),
    []
  );

  const settle = useCallback((value: boolean) => {
    setPending((current) => {
      current?.resolve(value);
      return null;
    });
  }, []);

  const dialog = (
    <Sheet
      open={pending !== null}
      onOpenChange={(open) => {
        if (!open) settle(false);
      }}
    >
      <SheetContent className="w-full max-w-[440px]">
        <SheetHeader>
          <DialogTitle className="text-lg font-medium">
            {pending?.title ?? ""}
          </DialogTitle>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-4 p-4">
          {pending?.description ? (
            <DialogDescription className="text-sm leading-6 not-italic">
              {pending.description}
            </DialogDescription>
          ) : null}
          <div className="mt-auto flex justify-end">
            <Button
              variant={pending?.tone === "default" ? "default" : "destructive"}
              onClick={() => settle(true)}
            >
              {pending?.confirmLabel ?? "Confirm"}
            </Button>
          </div>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );

  return { confirm, dialog };
}
