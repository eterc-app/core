import * as React from "react"
import { cn } from "@/lib/utils"

function Textarea({ className, id, placeholder, ...props }: React.ComponentProps<"textarea">) {
  // Labelled fields must not show a placeholder. See Input for the rule.
  const resolvedPlaceholder = id ? undefined : placeholder
  return (
    <textarea
      id={id}
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-40 w-full rounded-lg border border-input bg-background px-4 py-3 text-sm text-foreground transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:shadow-[0_0_16px_-8px_var(--ring)] disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70 aria-invalid:border-destructive aria-invalid:shadow-[0_0_16px_-8px_var(--destructive)]",
        className
      )}
      placeholder={resolvedPlaceholder}
      {...props}
    />
  )
}

export { Textarea }
