import { Slot } from 'radix-ui';
import { cva } from 'class-variance-authority';
import { cn } from '@site/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white hover:bg-primary-hover shadow-sm',
        outline: 'border border-line bg-white text-charcoal hover:bg-canvas',
        ghost: 'text-charcoal hover:bg-soft/60',
        light: 'bg-white text-primary hover:bg-soft',
        link: 'text-primary underline-offset-4 hover:underline px-0',
      },
      size: { sm: 'h-9 px-3.5 text-sm', md: 'h-11 px-5 text-[15px]', lg: 'h-12 px-6 text-base' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({ className, variant, size, asChild = false, ...props }) {
  const Comp = asChild ? Slot.Root : 'button';
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
