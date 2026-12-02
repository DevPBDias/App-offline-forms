import { Files, House, UserRound } from "lucide-react";
import Link from "next/link";

export default function Footer() {
  return (
    <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-teal-100 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur">
      <nav
        className="mx-auto grid w-full max-w-5xl grid-cols-3 px-3"
        aria-label="Navegacao principal"
      >
        <Link
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-teal-700"
          href="/"
          aria-current="page"
        >
          <House size={22} strokeWidth={2.2} aria-hidden="true" />
          <span className="text-xs font-semibold">Início</span>
        </Link>
        <Link
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-teal-600 transition-colors hover:text-teal-800"
          href="/records"
        >
          <Files size={22} strokeWidth={2} aria-hidden="true" />
          <span className="text-xs font-medium">Registros</span>
        </Link>
        <Link
          className="flex min-h-16 flex-col items-center justify-center gap-1 text-teal-600 transition-colors hover:text-teal-800"
          href="/profile"
        >
          <UserRound size={22} strokeWidth={2} aria-hidden="true" />
          <span className="text-xs font-medium">Perfil</span>
        </Link>
      </nav>
    </footer>
  );
}
