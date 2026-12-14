import Image from "next/image";

export function SplashScreen({ label = "Carregando..." }: { label?: string }) {
  return (
    <main
      className="grid min-h-[100dvh] w-full place-items-center bg-white px-6"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <Image
        src="/logo_sigfa.png"
        alt="SIGFA"
        width={280}
        height={280}
        priority
        className="h-auto w-[min(70vw,280px)] select-none"
        draggable={false}
      />
    </main>
  );
}
