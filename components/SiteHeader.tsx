import Link from "next/link";
import type { MeDTO } from "@/lib/types";
import LogoutButton from "./LogoutButton";
import Logo from "./Logo";
import NavLink from "./NavLink";

export default function SiteHeader({ me }: { me: MeDTO | null }) {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-6 px-4">
        <Logo />
        <nav aria-label="Principal" className="flex items-center gap-1 text-sm">
          <NavLink href="/">Partidos</NavLink>
          {me?.role === "user" && <NavLink href="/mi-cuenta">Mi cuenta</NavLink>}
          {me?.role === "admin" && <NavLink href="/admin">Administración</NavLink>}
          {me ? (
            <span className="ml-3 flex items-center gap-3 border-l border-line pl-4 text-muted">
              <span className="hidden max-w-48 truncate sm:inline">{me.email}</span>
              <LogoutButton />
            </span>
          ) : (
            <Link href="/login" className="ml-3 rounded-lg bg-inst px-3.5 py-1.5 font-medium text-inst-text hover:bg-tinta/85">
              Entrar
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
