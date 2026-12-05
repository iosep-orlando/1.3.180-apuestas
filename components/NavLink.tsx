"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" || path.startsWith("/partidos") : path.startsWith(href);
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={`rounded-lg px-3 py-1.5 font-medium ${active ? "bg-hoja text-tinta" : "text-muted hover:text-tinta"}`}>
      {children}
    </Link>
  );
}
