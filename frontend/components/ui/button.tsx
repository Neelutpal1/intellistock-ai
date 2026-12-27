import { cva, type VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ComponentProps } from "react";

const buttonVariants = cva("btn", {
  variants: {
    variant: { default:"primary", secondary:"secondary", danger:"danger" },
    size: { default:"", small:"small" }
  },
  defaultVariants: { variant:"default", size:"default" }
});

export function Button({className, variant, size, ...props}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button className={twMerge(clsx(buttonVariants({variant,size}),className))} {...props}/>;
}

