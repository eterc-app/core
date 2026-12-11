import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  action,
  className,
}: {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center bg-background px-6 py-14 text-center",
        className
      )}
    >
      <div className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <h2 className="mt-4 text-sm font-semibold text-muted-foreground">{title}</h2>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
