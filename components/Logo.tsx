import Link from "next/link";

/** La marca: tres barras (1 · X · 2) y el nombre. */
export default function Logo() {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-tinta">
      <span className="flex h-4 items-end gap-0.5" aria-hidden="true">
        <span className="h-4 w-1.5 rounded-sm bg-pick1" />
        <span className="h-2.5 w-1.5 rounded-sm bg-pickx" />
        <span className="h-3 w-1.5 rounded-sm bg-pick2" />
      </span>
      El Bote
    </Link>
  );
}
