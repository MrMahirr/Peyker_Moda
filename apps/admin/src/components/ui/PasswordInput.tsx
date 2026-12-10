import React, { useState } from 'react';
import { cn } from '../../lib/utils';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from './Input';

export type PasswordInputProps = Omit<React.ComponentProps<typeof Input>, 'type' | 'suffix'>;

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ disabled, className, ...props }, ref) => {
    const [visible, setVisible] = useState(false);

    return (
      <Input
        ref={ref}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={cn('pr-14', className)}
        suffix={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            onMouseDown={(e) => e.preventDefault()}
            aria-label={visible ? 'Şifreyi gizle' : 'Şifreyi göster'}
            aria-pressed={visible}
            title={visible ? 'Şifreyi gizle' : 'Şifreyi göster'}
            disabled={disabled}
            className="size-11 sm:size-10 shrink-0 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-zinc-900/40 transition-colors disabled:opacity-50"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
        {...props}
      />
    );
  }
);

PasswordInput.displayName = 'PasswordInput';
