"use client";

import type { ChangeEvent } from "react";
import { Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface EmailInputFieldProps {
  id?: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  error?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

export function EmailInputField({
  id = "email",
  name = "email",
  label = "E-posta Adresi",
  value,
  onChange,
  placeholder = "ornek@email.com",
  required = true,
  disabled = false,
  autoComplete = "email",
  error,
  ariaInvalid,
  ariaDescribedBy,
}: EmailInputFieldProps) {
  const errorId = `${id}-error`;
  const isInvalid = Boolean(error) || Boolean(ariaInvalid);
  const describedBy = error ? errorId : ariaDescribedBy;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required && (
          <span className="text-rose-600" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </Label>
      <div className="relative">
        <Mail
          className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-stone-400"
          aria-hidden="true"
        />
        <Input
          id={id}
          name={name}
          type="email"
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={isInvalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-12 border-stone-200 bg-stone-50 pl-10",
            error && "border-rose-500 focus-visible:ring-rose-500",
          )}
          required={required}
        />
      </div>
      {error && (
        <p id={errorId} className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
