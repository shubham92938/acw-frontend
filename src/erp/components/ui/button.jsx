import { Slot } from 'radix-ui';
import { cva } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@erp/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white hover:bg-primary-hover shadow-sm',
        outline: 'border border-line bg-white text-charcoal hover:bg-canvas',
        ghost: 'text-charcoal hover:bg-soft/60',
        light: 'bg-white text-primary hover:bg-soft',
        link: 'text-primary underline-offset-4 hover:underline px-0 h-auto',
        danger: 'bg-danger text-white hover:bg-red-700 shadow-sm',
        soft: 'bg-soft text-primary hover:bg-soft/70',
      },
      size: { xs: 'h-8 px-2.5 text-xs', sm: 'h-9 px-3.5 text-sm', md: 'h-10 px-4 text-sm', lg: 'h-11 px-5 text-[15px]', icon: 'size-9 p-0' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({ className, variant, size, asChild = false, loading = false, children, disabled, type = 'button', ...props }) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} disabled={asChild ? undefined : disabled || loading} type={asChild ? undefined : type} aria-busy={loading || undefined} {...props}>
      {asChild ? children : <>{loading && <Loader2 className="animate-spin" aria-hidden />}{children}</>}
    </Comp>
  );
}
