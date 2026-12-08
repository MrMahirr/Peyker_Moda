"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface PasswordInputFieldProps {
  id: string;
  name?: string;
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  disabled?: boolean;
  autoComplete?: string;
  rightHeaderSlot?: ReactNode;
  inputClassName?: string;
  compact?: boolean;
  error?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

export function PasswordInputField({
  id,
  name,
  label,
  value,
  onChange,
  placeholder = "••••••••",
  required = true,
  minLength,
  disabled = false,
  autoComplete,
  rightHeaderSlot,
  inputClassName,
  compact = false,
  error,
  ariaInvalid,
  ariaDescribedBy,
}: PasswordInputFieldProps) {
  const [showPassword, setShowPassword] = useState(false);
  const errorId = `${id}-error`;
  const isInvalid = Boolean(error) || Boolean(ariaInvalid);
  const describedBy = error ? errorId : ariaDescribedBy;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>
          {label}
          {required && (
            <span className="text-rose-600" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </Label>
        {rightHeaderSlot}
      </div>
      <div className="relative">
        <Lock
          className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400"
          aria-hidden="true"
        />
        <Input
          id={id}
          name={name ?? id}
          type={showPassword ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          minLength={minLength}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={isInvalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "border-stone-200 bg-stone-50 pr-12 pl-10",
            compact ? "h-11" : "h-12",
            error && "border-rose-500 focus-visible:ring-rose-500",
            inputClassName,
          )}
          required={required}
        />
        <button
          type="button"
          aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
          aria-pressed={showPassword}
          onClick={() => setShowPassword((prev) => !prev)}
          disabled={disabled}
          className="absolute top-1/2 right-0.5 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-stone-500 transition-colors hover:text-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:pointer-events-none disabled:opacity-50"
        >
          {showPassword ? (
            <EyeOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>
      {error && (
        <p id={errorId} className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
