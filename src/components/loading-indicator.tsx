type LoadingSpinnerProps = {
  size?: "small" | "medium" | "large";
  tone?: "brand" | "inverse";
};

const spinnerSizes = {
  small: "size-4 border-2",
  medium: "size-5 border-2",
  large: "size-12 border-[3px]",
};

const spinnerTones = {
  brand: "border-teal-100 border-t-teal-700",
  inverse: "border-white/40 border-t-white",
};

export function LoadingSpinner({
  size = "medium",
  tone = "brand",
}: LoadingSpinnerProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full motion-safe:animate-spin ${spinnerSizes[size]} ${spinnerTones[tone]}`}
    />
  );
}

export function LoadingIndicator({
  label,
  size = "medium",
  className = "",
}: {
  label: string;
  size?: Exclude<LoadingSpinnerProps["size"], "large">;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 text-sm text-slate-600 ${className}`}
      role="status"
      aria-live="polite"
    >
      <LoadingSpinner size={size} />
      <span>{label}</span>
    </div>
  );
}
