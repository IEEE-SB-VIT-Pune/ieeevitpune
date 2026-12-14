"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import ScrambleHover from "@/components/ui/scramble-hover";
import ieeeLogo from "@/assets/images/footer/IEEE_logo2.png";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "USER";
  status: "ACTIVE" | "INACTIVE";
}

const baseLinks = [
  { label: "Home", path: "/" },
  { label: "About Us", path: "/about" },
  { label: "Activities", path: "/activities" },
  { label: "Events", path: "/events" },
];

const Navbar = () => {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [recruitmentLive, setRecruitmentLive] = useState(false);
  const [showRecruitmentLink, setShowRecruitmentLink] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json();
        if (data.success && data.user) {
          setUser(data.user);
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      }
    }
    checkAuth();
  }, [pathname]);

  useEffect(() => {
    async function checkRecruitmentStatus() {
      try {
        const res = await fetch("/api/recruitment/config");
        const data = await res.json();
        if (data.success && data.data) {
          const formLive = data.data.interviewForm?.isCurrentlyLive;
          const bookingLive = data.data.slotBooking?.isCurrentlyLive;
          const opex = data.data.opexSettings;
          const live = Boolean(formLive || bookingLive);
          setRecruitmentLive(live);
          setShowRecruitmentLink(
            Boolean(opex ? opex.recruitmentPortalEnabled && opex.showNavbarLink && live : live)
          );
        }
      } catch {
        // Fail silently
      }
    }
    checkRecruitmentStatus();
  }, [pathname]);

  const navLinks = [...baseLinks];
  if (showRecruitmentLink) {
    navLinks.push({ label: "Recruitment", path: "/recruitment" });
  }
  if (user) {
    if (user.role === "ADMIN") {
      navLinks.push({ label: "CMS Admin", path: "/dashboard" });
    } else {
      navLinks.push({ label: "Profile", path: "/profile" });
    }
  } else {
    navLinks.push({ label: "Sign In", path: "/login" });
  }

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setUser(null);
        router.push("/login");
        router.refresh();
      }
    } catch (err) {
      console.error("Logout failed", err);
    } finally {
      setLoggingOut(false);
      setMobileOpen(false);
    }
  };

  const linkClass = (path: string, mobile = false) => {
    const isActive = pathname === path;
    if (mobile) {
      return cn(
        "px-4 py-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-between",
        isActive
          ? "bg-primary/10 text-primary border border-primary/20"
          : "text-muted-foreground hover:bg-secondary/40"
      );
    }
    return cn(
      "relative px-4 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-1",
      isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
    );
  };

  const logoutButtonClass = (mobile = false) =>
    mobile
      ? "px-4 py-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-between bg-destructive/10 text-destructive border border-destructive/20 hover:bg-destructive/20 text-left w-full"
      : "relative px-4 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-1 text-destructive hover:text-destructive/80";

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
      <div className="w-full flex h-16 items-center justify-start px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex items-center gap-2">
            <div className="h-14 w-14 rounded-lg bg-card/60 p-1">
              <Image
                src={ieeeLogo}
                alt="IEEE logo"
                width={48}
                height={48}
                className="h-full w-full object-contain"
              />
            </div>
          </div>
          <span className="text-lg font-bold tracking-tight hidden sm:inline">
            <span className="text-foreground">Student Branch</span>
          </span>
        </Link>

        <div className="hidden md:flex items-center gap-1 ml-auto">
          {navLinks.map((link) => {
            const isActive = pathname === link.path;
            const isRecruitment = link.label === "Recruitment";

            return (
              <Link
                key={link.path}
                href={link.path}
                onClick={() => setMobileOpen(false)}
                className={linkClass(link.path)}
              >
                <ScrambleHover
                  text={link.label}
                  scrambleSpeed={40}
                  sequential={true}
                  revealDirection="start"
                  useOriginalCharsOnly={false}
                  characters="abcdefghijklmnopqrstuvwxyz"
                />

                {isRecruitment && recruitmentLive && (
                  <span className="relative flex h-2 w-2 ml-1">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_8px_#10b981]" />
                  </span>
                )}

                {isActive && (
                  <motion.div
                    layoutId="nav-indicator"
                    className="absolute inset-0 rounded-md bg-primary/10 border border-primary/20 pointer-events-none"
                    transition={{ type: "spring", duration: 0.5 }}
                  />
                )}
              </Link>
            );
          })}

          {user && (
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className={logoutButtonClass()}
              aria-label="Log out"
            >
              <ScrambleHover
                text={loggingOut ? "Logging out…" : "Logout"}
                scrambleSpeed={40}
                sequential={true}
                revealDirection="start"
                useOriginalCharsOnly={false}
                characters="abcdefghijklmnopqrstuvwxyz"
              />
            </button>
          )}
        </div>

        <button
          className="md:hidden p-2 text-muted-foreground hover:text-foreground ml-auto rounded-lg hover:bg-muted/40 transition-colors"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="md:hidden border-t border-border/50 bg-background/95 backdrop-blur-xl overflow-hidden shadow-2xl"
          >
            <div className="container mx-auto px-4 py-4 flex flex-col gap-2">
              {navLinks.map((link) => {
                const isRecruitment = link.label === "Recruitment";

                return (
                  <Link
                    key={link.path}
                    href={link.path}
                    onClick={() => setMobileOpen(false)}
                    className={linkClass(link.path, true)}
                  >
                    <span>{link.label}</span>

                    {isRecruitment && recruitmentLive && (
                      <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold tracking-wider animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        LIVE
                      </span>
                    )}
                  </Link>
                );
              })}

              {user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className={logoutButtonClass(true)}
                  aria-label="Log out"
                >
                  <span>{loggingOut ? "Logging out…" : "Logout"}</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
