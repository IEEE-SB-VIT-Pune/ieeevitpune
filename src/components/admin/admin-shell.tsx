"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  LayoutDashboard,
  Menu,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const navItems = [
  { href: "/dashboard", label: "CMS Console", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/interview-analytics", label: "Analytics", icon: BarChart3 },
];

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard" || pathname === "/admin/dashboard";
    return pathname.startsWith(href);
  };

  return (
    <div className="relative z-10 min-h-[calc(100vh-4rem)] w-full overflow-x-clip">
      <div className="mx-auto max-w-[1600px] w-full px-3 sm:px-5 lg:px-8 py-4 sm:py-6">
        <header className="flex flex-col gap-4 border-b border-border/50 pb-4 mb-4 sm:mb-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground uppercase flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-primary shrink-0" />
                <span className="truncate">{title}</span>
              </h1>
              {subtitle && (
                <p className="text-xs text-muted-foreground mt-1 break-words">{subtitle}</p>
              )}
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="md:hidden shrink-0 h-9 w-9"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-label="Toggle admin navigation"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </Button>
          </div>

          <nav
            className={cn(
              "flex flex-col md:flex-row md:items-center gap-2 md:gap-3",
              mobileNavOpen ? "flex" : "hidden md:flex"
            )}
          >
            <div className="flex flex-col sm:flex-row flex-wrap gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold uppercase transition-colors",
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card/40 text-muted-foreground border-border hover:text-foreground hover:bg-muted/20"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
            {actions && (
              <div className="flex flex-wrap items-center gap-2 md:ml-auto">{actions}</div>
            )}
          </nav>
        </header>

        {children}
      </div>
    </div>
  );
}
