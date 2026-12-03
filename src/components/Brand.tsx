import Link from "next/link";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/lobby" className="flex items-center gap-2.5">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#f8d98a] via-[#f5c451] to-[#c98a1b] text-[15px] font-black text-[#1a1305] shadow-[0_8px_24px_-8px_rgba(245,196,81,.8)]">
        B
        <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#16c784] ring-2 ring-[#06060a]" />
      </span>
      {!compact && (
        <span className="text-[17px] font-black tracking-tight">
          CASINO <span className="gold-text">BOULA</span>
        </span>
      )}
    </Link>
  );
}

export function BrandStatic() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#f8d98a] via-[#f5c451] to-[#c98a1b] text-[15px] font-black text-[#1a1305]">
        B
      </span>
      <span className="text-[17px] font-black tracking-tight">
        CASINO <span className="gold-text">BOULA</span>
      </span>
    </div>
  );
}
