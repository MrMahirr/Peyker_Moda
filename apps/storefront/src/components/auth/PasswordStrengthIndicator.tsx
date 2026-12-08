"use client";

interface PasswordStrengthIndicatorProps {
  password: string;
}

interface StrengthInfo {
  score: number;
  label: string;
  barColorClass: string;
  textColorClass: string;
}

function evaluatePasswordStrength(password: string): StrengthInfo {
  if (!password) {
    return {
      score: 0,
      label: "",
      barColorClass: "bg-stone-200",
      textColorClass: "text-stone-500",
    };
  }

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[A-ZÇĞİÖŞÜ]/.test(password) && /[a-zçğıöşü]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü]/.test(password)) points += 1;

  if (password.length < 8 || points <= 1) {
    return {
      score: 1,
      label: "Zayıf",
      barColorClass: "bg-rose-500",
      textColorClass: "text-rose-600",
    };
  }

  if (points <= 3) {
    return {
      score: 2,
      label: "Orta",
      barColorClass: "bg-amber-500",
      textColorClass: "text-amber-700",
    };
  }

  return {
    score: 3,
    label: "Güçlü",
    barColorClass: "bg-emerald-600",
    textColorClass: "text-emerald-700",
  };
}

export function PasswordStrengthIndicator({
  password,
}: PasswordStrengthIndicatorProps) {
  if (!password) return null;

  const strength = evaluatePasswordStrength(password);

  return (
    <div className="space-y-1.5 pt-1" aria-live="polite">
      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((level) => (
          <div
            key={level}
            className={`h-1.5 rounded-full transition-colors ${
              strength.score >= level ? strength.barColorClass : "bg-stone-200"
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-stone-500">En az 8 karakter</span>
        <span className={`font-medium ${strength.textColorClass}`}>
          Şifre gücü: {strength.label}
        </span>
      </div>
    </div>
  );
}
