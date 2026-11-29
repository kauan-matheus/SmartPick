"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { managerNavItems, navItems } from "@/components/nav-items";
import { useNavVariant, type NavigationVariant } from "@/components/use-nav-variant";
import { cn } from "@/lib/utils";

export function BottomNav({ variant }: { variant?: NavigationVariant }) {
  const pathname = usePathname();
  const activeVariant = useNavVariant(variant);
  const items = activeVariant === "manager" ? managerNavItems : navItems;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-[#e8e2d9] bg-[#faf8f5]/95 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_28px_-24px_rgba(40,28,12,0.35)] backdrop-blur md:hidden">
      {items.map(({ label, icon: Icon, href }) => {
        const className = cn(
          "flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-2 text-center text-xs",
          href === pathname
            ? "bg-orange-soft font-semibold text-orange"
            : "text-neutral-600"
        );
        const content = (
          <>
            <Icon className="size-5" />
            <span className="max-w-full truncate">{label}</span>
          </>
        );

        return href ? (
          <Link key={label} href={href} className={className}>
            {content}
          </Link>
        ) : (
          <button key={label} type="button" className={className}>
            {content}
          </button>
        );
      })}
    </nav>
  );
}
