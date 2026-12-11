import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, id, placeholder, ...props }: React.ComponentProps<"input">) {
  // Labelled fields must not show a placeholder. A field with an id is bound to
  // a Label; search and picker fields without an id may keep their hint.
  const resolvedPlaceholder = id ? undefined : placeholder
  return (
    <input
      type={type}
      id={id}
      data-slot="input"
      className={cn(
        "h-13 w-full min-w-0 rounded-lg border border-input bg-control px-4 py-2 text-sm text-foreground transition-[border-color,box-shadow] outline-none file:inline-flex file:h-8 file:border-0 file:bg-transparent file:text-sm file:font-semibold file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:shadow-[0_0_16px_-8px_var(--ring)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70 aria-invalid:border-destructive aria-invalid:shadow-[0_0_16px_-8px_var(--destructive)]",
        className
      )}
      placeholder={resolvedPlaceholder}
      {...props}
    />
  )
}

export { Input }
