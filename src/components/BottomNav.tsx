"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ClipboardList, Settings, LucideIcon, Globe2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useTimerUI } from "@/hooks/useTimerUI";
import { triggerNavigationProgress } from "./PageTransitionWrapper";

const navItems: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/routine", label: "Routine", icon: ClipboardList },
  { href: "/reformers", label: "Reformers", icon: Globe2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { isUIVisible } = useTimerUI();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const isTimerPage = pathname?.startsWith('/timer');

  if (!user) {
    return null;
  }

  return (
    <nav className={cn(
        "fixed bottom-0 inset-x-0 z-50 bg-background border-t border-border shadow-lg transition-transform duration-300",
        isTimerPage && !isUIVisible && "translate-y-full"
    )}>
        <div className="relative flex justify-around items-center h-16">
            {navItems.map(({ href, label, icon: Icon }) => {
                const isActive = pathname === href || pendingHref === href;

                return (
                    <Link
                        key={label}
                        href={href}
                        onClick={() => {
                          if (pathname !== href) {
                            setPendingHref(href);
                            triggerNavigationProgress();
                          }
                        }}
                        className={cn(
                            "flex flex-col items-center justify-center gap-1 text-muted-foreground w-full h-full transition-colors relative active:scale-95",
                            isActive ? "text-foreground" : "hover:text-foreground",
                            pendingHref === href && "opacity-80"
                        )}
                        >
                        <Icon className={cn("h-6 w-6", pendingHref === href && "animate-pulse text-primary")} />
                        <span className="text-xs font-medium">{label}</span>
                    </Link>
                )
            })}
        </div>
    </nav>
  );
}
