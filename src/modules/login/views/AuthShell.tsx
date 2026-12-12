import type { ReactNode } from "react";
import NextImage from "next/image";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";

export interface AuthBrand {
  name?: string;
  logo?: string;
}

/**
 * Shared Eterc authentication surface. Every login/reset variant uses the same
 * neutral canvas, white card, and black primary action as the admin workspace.
 */
export function AuthShell({
  title,
  description: _description,
  children,
  className,
  brand,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  brand?: AuthBrand;
}) {
  const name =
    typeof brand?.name === "string" && brand.name.trim()
      ? brand.name.trim()
      : "Eterc";
  const logo =
    typeof brand?.logo === "string" && brand.logo.trim()
      ? brand.logo.trim()
      : "/company-logo.png";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-5">
      <Card
        className={`w-full max-w-[440px] border-border bg-transparent shadow-none ${className ?? ""}`}
      >
        <CardHeader className="justify-items-center text-center">
          <NextImage
            src={logo}
            alt={name}
            width={44}
            height={44}
            className="mb-2 size-11 rounded-lg border border-border bg-control object-contain"
            priority
          />
          <h1 className="text-lg leading-snug font-medium">{title}</h1>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        {name} · Private by default
      </p>
    </main>
  );
}
