'use client'

import * as React from 'react'
import { cn } from '#/lib/utils'

// The shadcn set in this project has no `label` primitive, and the POS forms are
// touch targets where the label is part of the hit area. A plain element with
// the same class contract keeps the dialogs consistent without pulling in
// another Radix dependency.

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        'text-sm font-medium leading-none text-foreground select-none',
        'peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        className,
      )}
      {...props}
    />
  )
}
