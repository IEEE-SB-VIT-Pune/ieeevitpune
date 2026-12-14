"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  Calendar,
  ArrowRight,
  ShieldCheck,
  ChevronDown,
  RefreshCw,
  FileText,
  ExternalLink,
  Sparkles,
} from "lucide-react";

import opexPoster from "@/assets/images/events/opex/OpexRecruitment.jpeg";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { getProfile, type UserProfile } from "@/services/auth";
import {
  DEFAULT_OPEX_SETTINGS,
  type RecruitmentPublicConfig,
} from "@/lib/recruitment-config";

const opexFormSchema = z.object({
  fullName: z.string().min(1, "Full name is required").trim(),
  branch: z.string().min(1, "Please select your branch").trim(),
  contactNumber: z.string().min(10, "Contact number must be at least 10 digits").trim(),
  collegeEmail: z.string().min(1, "College Email ID is required").email("Enter a valid college email").trim(),
  domains: z.array(z.string()).min(1, "Select at least one domain"),
  firstPreference: z.string(),
  secondPreference: z.string(),
  thirdPreference: z.string(),
  aboutAndWhyIeee: z.string(),
  skillsForDomain: z.string(),
  ideaOrInitiative: z.string(),
  additionalThoughts: z.string(),
});

type OpexFormValues = z.infer<typeof opexFormSchema>;

interface SlotDetails {
  id: string;
  dateTime: string;
  endDateTime: string;
  maxStudents: number;
  availableSpots: number;
  isFull: boolean;
  studentsCount: number;
}

interface MyBookingDetails {
  slotId: string;
  dateTime: string;
  endDateTime: string;
  panel: number;
  bookedAt: string;
}

export default function RecruitmentPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<RecruitmentPublicConfig | null>(null);

  // Workflow states
  const [step, setStep] = useState<"verify" | "apply" | "whatsapp" | "book">("verify");

  // OTP states
  const [otpCode, setOtpCode] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpSuccess, setOtpSuccess] = useState<string | null>(null);

  // Apply Form states
  const [applyLoading, setApplyLoading] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});

  // Booking states
  const [slots, setSlots] = useState<SlotDetails[]>([]);
  const [myBooking, setMyBooking] = useState<MyBookingDetails | null>(null);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});
  const [isBrochureOpen, setIsBrochureOpen] = useState(false);

  const settings = config?.opexSettings || DEFAULT_OPEX_SETTINGS;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<OpexFormValues>({
    resolver: zodResolver(opexFormSchema),
    defaultValues: {
      fullName: "",
      branch: "",
      contactNumber: "",
      collegeEmail: "",
      domains: [],
      firstPreference: "",
      secondPreference: "",
      thirdPreference: "",
      aboutAndWhyIeee: "",
      skillsForDomain: "",
      ideaOrInitiative: "",
      additionalThoughts: "",
    },
  });

  const selectedDomains = watch("domains") || [];
  const firstPref = watch("firstPreference") || "";
  const secondPref = watch("secondPreference") || "";
  const thirdPref = watch("thirdPreference") || "";

  const loadConfig = async (): Promise<RecruitmentPublicConfig | null> => {
    try {
      const res = await fetch("/api/recruitment/config");
      const data = await res.json();
      if (data.success && data.data) {
        setConfig(data.data);
        return data.data;
      }
    } catch (err) {
      console.error("Failed to load config", err);
    }
    return null;
  };

  const loadUserData = async () => {
    try {
      const loadedConfig = await loadConfig();
      const activeSettings = loadedConfig?.opexSettings || DEFAULT_OPEX_SETTINGS;

      const response = await getProfile();
      if (response.success && response.user) {
        if (response.user.role !== "USER") {
          router.push("/dashboard");
          return;
        }

        setUser(response.user);
        setValue("fullName", response.user.name);
        setValue("collegeEmail", response.user.email);

        if (activeSettings.requireEmailOtp && !response.user.isEmailVerified) {
          setStep("verify");
        } else if (!response.user.hasSubmittedOpex) {
          setStep("apply");
        } else if (activeSettings.requireSlotBooking) {
          const myRes = await fetch("/api/recruitment/booking/my-booking");
          const myData = await myRes.json();
          if (myData.success && myData.data) {
            setMyBooking(myData.data);
            setStep("book");
          } else {
            setMyBooking(null);
            const slotsRes = await fetch("/api/recruitment/booking/available-slots");
            const slotsData = await slotsRes.json();
            if (slotsData.success && slotsData.data) {
              setSlots(slotsData.data);
            }
            setStep("whatsapp");
          }
        } else {
          setStep("whatsapp");
        }
      } else {
        router.push("/register?from=/recruitment");
      }
    } catch (err) {
      console.error("Failed to load user session", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUserData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const loadBookingInfo = async () => {
    setBookingLoading(true);
    try {
      const myRes = await fetch("/api/recruitment/booking/my-booking");
      const myData = await myRes.json();
      if (myData.success && myData.data) {
        setMyBooking(myData.data);
      } else {
        setMyBooking(null);
        const slotsRes = await fetch("/api/recruitment/booking/available-slots");
        const slotsData = await slotsRes.json();
        if (slotsData.success && slotsData.data) {
          setSlots(slotsData.data);
        }
      }
    } catch (err) {
      console.error("Failed to load booking slots", err);
    } finally {
      setBookingLoading(false);
    }
  };

  // --- OTP Verification Logic ---
  const handleSendOtp = async () => {
    setOtpLoading(true);
    setOtpError(null);
    setOtpSuccess(null);
    try {
      const res = await fetch("/api/recruitment/otp/send", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setOtpSent(true);
        setOtpSuccess(data.message);
      } else {
        setOtpError(data.message || "Failed to send verification code.");
      }
    } catch {
      setOtpError("Network error: Please check your connection.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpCode.length !== 6) {
      setOtpError("OTP code must be exactly 6 digits.");
      return;
    }

    setOtpLoading(true);
    setOtpError(null);
    setOtpSuccess(null);
    try {
      const res = await fetch("/api/recruitment/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otp: otpCode }),
      });
      const data = await res.json();
      if (data.success) {
        setOtpSuccess("Email address successfully verified!");
        setTimeout(() => {
          loadUserData();
        }, 1200);
      } else {
        setOtpError(data.message || "Verification failed. Please try again.");
      }
    } catch {
      setOtpError("Network error: Please try again.");
    } finally {
      setOtpLoading(false);
    }
  };

  // Keep preference dropdowns in sync if a domain is unchecked
  const handleDomainToggle = (domain: string, checked: boolean) => {
    if (checked) {
      if (selectedDomains.length >= settings.maxDomainsSelectable) return;
      const next = [...selectedDomains, domain];
      setValue("domains", next, { shouldValidate: true });
      // Auto-fill next open preference slot for convenience
      if (settings.enablePreferenceRanking) {
        if (!firstPref) setValue("firstPreference", domain);
        else if (!secondPref) setValue("secondPreference", domain);
        else if (!thirdPref) setValue("thirdPreference", domain);
      }
    } else {
      const next = selectedDomains.filter((d) => d !== domain);
      setValue("domains", next, { shouldValidate: true });
      if (firstPref === domain) setValue("firstPreference", "");
      if (secondPref === domain) setValue("secondPreference", "");
      if (thirdPref === domain) setValue("thirdPreference", "");
    }
  };

  // --- Submit Application Logic ---
  const onApplySubmit = async (values: OpexFormValues) => {
    setApplyError(null);

    if (values.domains.length > settings.maxDomainsSelectable) {
      setApplyError(`You can select at most ${settings.maxDomainsSelectable} domain(s).`);
      return;
    }

    if (settings.enablePreferenceRanking) {
      if (!values.firstPreference.trim()) {
        setApplyError("Please select your First Preference domain.");
        return;
      }
      if (settings.requireSecondPreference && !values.secondPreference.trim()) {
        setApplyError("Please select your Second Preference domain.");
        return;
      }
      if (settings.requireThirdPreference && !values.thirdPreference.trim()) {
        setApplyError("Please select your Third Preference domain.");
        return;
      }
    }

    if (settings.requireAboutAndWhyIeee && !values.aboutAndWhyIeee.trim()) {
      setApplyError(`Please answer: "${settings.labelAboutAndWhyIeee}"`);
      return;
    }
    if (settings.requireSkillsForDomain && !values.skillsForDomain.trim()) {
      setApplyError(`Please answer: "${settings.labelSkillsForDomain}"`);
      return;
    }
    if (settings.requireIdeaOrInitiative && !values.ideaOrInitiative.trim()) {
      setApplyError(`Please answer: "${settings.labelIdeaOrInitiative}"`);
      return;
    }
    if (settings.requireAdditionalThoughts && !values.additionalThoughts.trim()) {
      setApplyError(`Please answer: "${settings.labelAdditionalThoughts}"`);
      return;
    }

    for (const q of settings.customQuestions) {
      if (q.required && !(customAnswers[q.id] || "").trim()) {
        setApplyError(`Please answer: "${q.label}"`);
        return;
      }
    }

    setApplyLoading(true);
    try {
      const res = await fetch("/api/recruitment/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          customAnswers,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setStep("whatsapp");
        if (settings.requireSlotBooking) {
          loadBookingInfo();
        }
      } else {
        setApplyError(data.message || "Submission failed.");
      }
    } catch {
      setApplyError("Network error: Failed to submit application form.");
    } finally {
      setApplyLoading(false);
    }
  };

  // --- Booking Operations Logic ---
  const handleBookSlot = async (slotId: string) => {
    setBookingLoading(true);
    setBookingError(null);
    setBookingSuccess(null);
    try {
      const res = await fetch("/api/recruitment/booking/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId }),
      });
      const data = await res.json();
      if (data.success) {
        setBookingSuccess("Interview slot booked successfully!");
        setSelectedSlotId(null);
        loadBookingInfo();
      } else {
        setBookingError(data.message || "Failed to book slot.");
      }
    } catch {
      setBookingError("Network error: Failed to confirm booking.");
    } finally {
      setBookingLoading(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!confirm("Are you sure you want to cancel your booked interview slot?")) return;

    setBookingLoading(true);
    setBookingError(null);
    setBookingSuccess(null);
    try {
      const res = await fetch("/api/recruitment/booking/cancel", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setBookingSuccess("Booking cancelled successfully.");
        setMyBooking(null);
        loadBookingInfo();
      } else {
        setBookingError(data.message || "Failed to cancel booking.");
      }
    } catch {
      setBookingError("Network error: Failed to cancel booking.");
    } finally {
      setBookingLoading(false);
    }
  };

  const formatTimeStr = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  };

  const groupSlotsByDate = () => {
    const groups: Record<string, SlotDetails[]> = {};
    slots.forEach((s) => {
      const dateStr = new Date(s.dateTime).toDateString();
      if (!groups[dateStr]) groups[dateStr] = [];
      groups[dateStr].push(s);
    });
    return groups;
  };

  const toggleExpandDate = (dateStr: string) => {
    setExpandedDates((prev) => ({
      ...prev,
      [dateStr]: !prev[dateStr],
    }));
  };

  if (loading) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm font-semibold text-muted-foreground">Loading recruitment portal...</p>
        </div>
      </div>
    );
  }

  if (!settings.recruitmentPortalEnabled) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
        <Card className="max-w-md w-full border border-border bg-card/40 backdrop-blur-md text-center">
          <CardHeader className="space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-muted/40 text-muted-foreground flex items-center justify-center">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl font-bold">Recruitment</CardTitle>
            <CardDescription className="text-sm text-muted-foreground leading-relaxed">
              {settings.closedPortalMessage}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <Link href="/">
              <Button className="w-full">Go Back Home</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!user) return null;

  const isApplyClosed =
    (step === "verify" || step === "apply") && (!config || !config.interviewForm?.isCurrentlyLive);
  if (isApplyClosed) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
        <Card className="max-w-md w-full border border-border bg-card/40 backdrop-blur-md text-center">
          <CardHeader className="space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl font-bold">Applications Closed</CardTitle>
            <CardDescription className="text-sm text-muted-foreground leading-relaxed">
              {settings.closedFormMessage}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <Link href="/">
              <Button className="w-full">Go Back Home</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isBookingClosed =
    step === "book" && !myBooking && (!config || !config.slotBooking?.isCurrentlyLive);
  if (isBookingClosed) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center p-4">
        <Card className="max-w-md w-full border border-border bg-card/40 backdrop-blur-md text-center">
          <CardHeader className="space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl font-bold">Interview Booking Closed</CardTitle>
            <CardDescription className="text-sm text-muted-foreground leading-relaxed">
              {settings.closedBookingMessage}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <Link href="/">
              <Button className="w-full">Go Back Home</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Dynamic step bar based on admin toggles
  const visibleSteps = [
    ...(settings.requireEmailOtp
      ? [{ id: "verify" as const, desktop: "Verify Email", mobile: "Verify" }]
      : []),
    { id: "apply" as const, desktop: "Application Form", mobile: "Apply" },
    { id: "whatsapp" as const, desktop: "Join WhatsApp", mobile: "WhatsApp" },
    ...(settings.requireSlotBooking
      ? [{ id: "book" as const, desktop: "Slot Booking", mobile: "Slot" }]
      : []),
  ];

  // Options for preference dropdowns: prefer selected domains if any are chosen, else full list
  const preferencePool = selectedDomains.length > 0 ? selectedDomains : settings.domains;
  const branchOptions =
    settings.branches && settings.branches.length > 0
      ? settings.branches
      : DEFAULT_OPEX_SETTINGS.branches;

  return (
    <div className="px-3 py-4 sm:p-6 relative z-10 max-w-4xl w-full mx-auto min-h-[calc(100vh-4rem)] space-y-5 sm:space-y-6 overflow-x-clip">
      {/* Page Header */}
      <header className="flex flex-col items-start pb-4 border-b border-border/40 gap-1 min-w-0">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider mb-1">
          <Sparkles className="h-3 w-3 shrink-0" />
          First Year (FY) Volunteers
        </div>
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-foreground break-words">
          {settings.portalTitle}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed break-words">
          {settings.portalSubtitle}
        </p>
      </header>

      {/* OPEX Recruitment Poster Banner */}
      {settings.showPoster && (
        <Card className="border border-border/60 bg-card/40 backdrop-blur-md overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4 sm:gap-6 p-3.5 sm:p-5 items-center">
            <div className="relative w-full max-w-[210px] sm:max-w-[240px] mx-auto aspect-[4/5] rounded-xl overflow-hidden border border-border/50 shadow-lg bg-muted/20">
              <Image
                src={opexPoster}
                alt="IEEE VIT Pune OPEX Recruitment Poster"
                fill
                className="object-cover"
                priority
              />
            </div>
            <div className="space-y-3 text-center md:text-left min-w-0">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Applications Open
              </span>
              <h2 className="text-base sm:text-xl font-bold text-foreground">
                Join as an FY OPEX Volunteer
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Be behind the IEEE events, grow with the community, and contribute for real impact at
                IEEE Student Branch, VIT Pune. Fill out the form below to apply for your preferred domains.
              </p>
              <div className="flex flex-wrap gap-1.5 sm:gap-2 justify-center md:justify-start pt-1">
                <span className="px-2.5 py-1 rounded-lg bg-muted/30 border border-border/40 text-[11px] font-semibold text-foreground">
                  Behind the IEEE events
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-muted/30 border border-border/40 text-[11px] font-semibold text-foreground">
                  With the community
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-muted/30 border border-border/40 text-[11px] font-semibold text-foreground">
                  For the real impact
                </span>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Clean Minimalist Step Progress Bar */}
      <div
        className="grid gap-1 sm:gap-2.5 border border-border/40 bg-card/40 p-1.5 sm:p-2 rounded-xl backdrop-blur-md shadow-sm"
        style={{ gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(0, 1fr))` }}
      >
        {visibleSteps.map((s, idx) => (
          <div
            key={s.id}
            className={`min-w-0 py-2 px-1 sm:px-3 rounded-lg text-[10px] sm:text-xs font-semibold text-center transition-all flex items-center justify-center gap-1 sm:gap-1.5 ${
              step === s.id
                ? "bg-primary text-black font-bold shadow-md shadow-primary/20"
                : "bg-muted/20 text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="shrink-0 w-4 h-4 rounded-full bg-current/20 flex items-center justify-center text-[10px] font-bold">
              {idx + 1}
            </span>
            <span className="hidden sm:inline truncate">{s.desktop}</span>
            <span className="sm:hidden truncate">{s.mobile}</span>
          </div>
        ))}
      </div>

      {/* STEP 1: VERIFY EMAIL */}
      {step === "verify" && (
        <Card className="border border-border/60 bg-card/40 backdrop-blur-md max-w-md w-full mx-auto">
          <CardHeader className="p-4 sm:p-6 pb-3">
            <div className="flex items-center gap-2 text-primary">
              <Mail className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base sm:text-lg">Email Verification OTP</CardTitle>
            </div>
            <CardDescription className="text-xs sm:text-sm leading-relaxed">
              We will send a 6-digit OTP code to verify your college email address:{" "}
              <span className="font-semibold text-foreground break-all">{user.email}</span>.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-2 space-y-4">
            {otpError && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-xs sm:text-sm text-destructive-foreground">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="break-words">{otpError}</span>
              </div>
            )}

            {otpSuccess && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg border border-green-500/25 bg-green-500/10 text-xs sm:text-sm text-green-400">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="break-words">{otpSuccess}</span>
              </div>
            )}

            {!otpSent ? (
              <Button
                onClick={handleSendOtp}
                disabled={otpLoading}
                className="w-full h-11 flex justify-center items-center gap-2 text-sm"
              >
                {otpLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Verification OTP ✉️
              </Button>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="otp">Enter 6-Digit OTP</Label>
                  <Input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    placeholder="E.g. 123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").substring(0, 6))}
                    disabled={otpLoading}
                    className="h-11 text-center font-bold tracking-[6px]"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <Button
                    onClick={handleVerifyOtp}
                    disabled={otpLoading || otpCode.length !== 6}
                    className="flex-1 h-11 flex justify-center items-center gap-2"
                  >
                    {otpLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Confirm Code
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleSendOtp}
                    disabled={otpLoading}
                    className="h-11 px-4"
                  >
                    Resend
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 2: OPEX RECRUITMENT APPLICATION FORM */}
      {step === "apply" && (
        <Card className="border border-border/60 bg-card/40 backdrop-blur-md overflow-hidden">
          <CardHeader className="p-4 sm:p-6 pb-3">
            <div className="flex items-center gap-2 text-primary">
              <ShieldCheck className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base sm:text-lg">OPEX Recruitment Application Form</CardTitle>
            </div>
            <CardDescription className="text-xs sm:text-sm">
              Fill in your personal details, select and rank your preferred domains, and answer the general questions.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-2">
            <form onSubmit={handleSubmit(onApplySubmit)} className="space-y-6">
              {applyError && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-xs sm:text-sm text-destructive-foreground">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="break-words">{applyError}</span>
                </div>
              )}

              <fieldset disabled={applyLoading} className="space-y-6 min-w-0">
                {/* SECTION 1: PERSONAL DETAILS */}
                <div className="form-section-title text-xs sm:text-sm font-bold uppercase tracking-wider text-muted-foreground pb-1 border-b border-border/40 mb-3">
                  {settings.section1Title}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="fullName" className="text-xs sm:text-sm">
                      1. {settings.labelFullName} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="fullName"
                      type="text"
                      placeholder="Enter your full name"
                      error={!!errors.fullName}
                      disabled={applyLoading}
                      className="h-11 sm:h-10"
                      {...register("fullName")}
                    />
                    {errors.fullName && (
                      <p className="text-xs font-semibold text-destructive">{errors.fullName.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="branch" className="text-xs sm:text-sm">
                      2. {settings.labelBranch} <span className="text-destructive">*</span>
                    </Label>
                    <select
                      id="branch"
                      disabled={applyLoading}
                      className={`flex h-11 sm:h-10 w-full max-w-full rounded-md border bg-background px-3 py-2 text-xs sm:text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${
                        errors.branch ? "border-destructive" : "border-border"
                      }`}
                      {...register("branch")}
                    >
                      <option value="">Select your branch</option>
                      {branchOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    {errors.branch && (
                      <p className="text-xs font-semibold text-destructive">
                        {errors.branch.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="contactNumber" className="text-xs sm:text-sm">
                      3. {settings.labelContactNumber} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="contactNumber"
                      type="tel"
                      inputMode="tel"
                      placeholder="10-digit WhatsApp / mobile number"
                      error={!!errors.contactNumber}
                      disabled={applyLoading}
                      className="h-11 sm:h-10"
                      {...register("contactNumber")}
                    />
                    {errors.contactNumber && (
                      <p className="text-xs font-semibold text-destructive">
                        {errors.contactNumber.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label htmlFor="collegeEmail" className="text-xs sm:text-sm">
                      4. {settings.labelCollegeEmail} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="collegeEmail"
                      type="email"
                      placeholder="name@vit.edu"
                      error={!!errors.collegeEmail}
                      disabled={applyLoading}
                      className="h-11 sm:h-10"
                      {...register("collegeEmail")}
                    />
                    {errors.collegeEmail && (
                      <p className="text-xs font-semibold text-destructive">
                        {errors.collegeEmail.message}
                      </p>
                    )}
                  </div>
                </div>

                {/* SECTION 2: DOMAIN PREFERENCES */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-border/40 mt-6 mb-3 pb-1 gap-2">
                  <div className="form-section-title text-sm font-bold uppercase tracking-wider text-muted-foreground">
                    {settings.section2Title}
                  </div>
                  {settings.showBrochureButton && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px] gap-1.5 border-primary/30 hover:border-primary bg-primary/5 hover:bg-primary/10 text-primary transition-all duration-300 self-start sm:self-auto"
                      onClick={() => setIsBrochureOpen(true)}
                    >
                      <FileText className="h-3 w-3" />
                      View Domains Brochure
                    </Button>
                  )}
                </div>

                <div className="space-y-2.5">
                  <Label>
                    1. {settings.labelDomainsQuestion} <span className="text-destructive">*</span>
                  </Label>
                  <p
                    className={`text-xs ${
                      selectedDomains.length === settings.maxDomainsSelectable
                        ? "text-amber-500 font-medium"
                        : "text-muted-foreground"
                    }`}
                  >
                    You can select up to {settings.maxDomainsSelectable} domain
                    {settings.maxDomainsSelectable !== 1 ? "s" : ""}. ({selectedDomains.length}/
                    {settings.maxDomainsSelectable} selected)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 bg-card/25 p-3 sm:p-3.5 rounded-lg border border-border/40">
                    {settings.domains.map((domain) => {
                      const isChecked = selectedDomains.includes(domain);
                      const isDisabled =
                        applyLoading ||
                        (!isChecked && selectedDomains.length >= settings.maxDomainsSelectable);
                      return (
                        <label
                          key={domain}
                          htmlFor={`domain-${domain}`}
                          className={`flex items-center gap-2.5 p-2 rounded-md border transition-colors min-h-[42px] ${
                            isChecked
                              ? "border-primary/50 bg-primary/10"
                              : "border-border/30 bg-background/30 hover:border-border/60"
                          } ${isDisabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                        >
                          <Checkbox
                            id={`domain-${domain}`}
                            checked={isChecked}
                            disabled={isDisabled}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                              handleDomainToggle(domain, e.target.checked)
                            }
                          />
                          <span className="text-xs font-medium text-foreground break-words">
                            {domain}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {errors.domains && (
                    <p className="text-xs font-semibold text-destructive">{errors.domains.message}</p>
                  )}
                </div>

                {settings.enablePreferenceRanking && (
                  <div className="space-y-3 pt-2">
                    <Label>
                      2. {settings.labelRankingQuestion} <span className="text-destructive">*</span>
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 bg-card/25 p-3.5 sm:p-4 rounded-lg border border-border/40">
                      {/* First Preference */}
                      <div className="space-y-1.5 min-w-0">
                        <Label htmlFor="firstPreference" className="text-xs text-muted-foreground">
                          First Preference <span className="text-destructive">*</span>
                        </Label>
                        <select
                          id="firstPreference"
                          className="flex h-11 sm:h-10 w-full max-w-full rounded-md border border-border bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                          disabled={applyLoading}
                          {...register("firstPreference")}
                        >
                          <option value="">Select 1st preference</option>
                          {preferencePool.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Second Preference */}
                      <div className="space-y-1.5 min-w-0">
                        <Label htmlFor="secondPreference" className="text-xs text-muted-foreground">
                          Second Preference{" "}
                          {settings.requireSecondPreference ? (
                            <span className="text-destructive">*</span>
                          ) : (
                            <span>(Optional)</span>
                          )}
                        </Label>
                        <select
                          id="secondPreference"
                          className="flex h-11 sm:h-10 w-full max-w-full rounded-md border border-border bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                          disabled={applyLoading}
                          {...register("secondPreference")}
                        >
                          <option value="">Select 2nd preference</option>
                          {preferencePool
                            .filter((d) => d !== firstPref)
                            .map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                        </select>
                      </div>

                      {/* Third Preference */}
                      <div className="space-y-1.5 min-w-0">
                        <Label htmlFor="thirdPreference" className="text-xs text-muted-foreground">
                          Third Preference{" "}
                          {settings.requireThirdPreference ? (
                            <span className="text-destructive">*</span>
                          ) : (
                            <span>(Optional)</span>
                          )}
                        </Label>
                        <select
                          id="thirdPreference"
                          className="flex h-11 sm:h-10 w-full max-w-full rounded-md border border-border bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                          disabled={applyLoading}
                          {...register("thirdPreference")}
                        >
                          <option value="">Select 3rd preference</option>
                          {preferencePool
                            .filter((d) => d !== firstPref && d !== secondPref)
                            .map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* SECTION 3: GENERAL QUESTIONS */}
                <div className="form-section-title text-sm font-bold uppercase tracking-wider text-muted-foreground pb-1 border-b border-border/40 mt-6 mb-3">
                  {settings.section3Title}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="aboutAndWhyIeee">
                    1. {settings.labelAboutAndWhyIeee}{" "}
                    {settings.requireAboutAndWhyIeee && <span className="text-destructive">*</span>}
                  </Label>
                  <textarea
                    id="aboutAndWhyIeee"
                    rows={3}
                    className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    placeholder="Introduce yourself and share what motivates you to join IEEE VIT Pune..."
                    disabled={applyLoading}
                    {...register("aboutAndWhyIeee")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="skillsForDomain">
                    2. {settings.labelSkillsForDomain}{" "}
                    {settings.requireSkillsForDomain && <span className="text-destructive">*</span>}
                  </Label>
                  <textarea
                    id="skillsForDomain"
                    rows={3}
                    className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    placeholder="E.g. Canva, Figma, video editing, social media content, teamwork, communication..."
                    disabled={applyLoading}
                    {...register("skillsForDomain")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ideaOrInitiative">
                    3. {settings.labelIdeaOrInitiative}{" "}
                    {settings.requireIdeaOrInitiative && <span className="text-destructive">*</span>}
                  </Label>
                  <textarea
                    id="ideaOrInitiative"
                    rows={3}
                    className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    placeholder="Share an event, campaign, or initiative idea you'd love to build with IEEE..."
                    disabled={applyLoading}
                    {...register("ideaOrInitiative")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="additionalThoughts">
                    4. {settings.labelAdditionalThoughts}{" "}
                    {settings.requireAdditionalThoughts ? (
                      <span className="text-destructive">*</span>
                    ) : (
                      <span className="text-muted-foreground text-xs">(Optional)</span>
                    )}
                  </Label>
                  <textarea
                    id="additionalThoughts"
                    rows={2}
                    className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    placeholder="Any questions, portfolio links, or additional thoughts..."
                    disabled={applyLoading}
                    {...register("additionalThoughts")}
                  />
                </div>

                {/* Dynamic Admin-Configured Extra Questions */}
                {settings.customQuestions.map((q, idx) => (
                  <div key={q.id} className="space-y-1.5">
                    <Label htmlFor={`custom-${q.id}`}>
                      {idx + 5}. {q.label}{" "}
                      {q.required ? (
                        <span className="text-destructive">*</span>
                      ) : (
                        <span className="text-muted-foreground text-xs">(Optional)</span>
                      )}
                    </Label>
                    <textarea
                      id={`custom-${q.id}`}
                      rows={2}
                      value={customAnswers[q.id] || ""}
                      onChange={(e) =>
                        setCustomAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      className="flex w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                      placeholder={q.placeholder || "Your answer..."}
                      disabled={applyLoading}
                    />
                  </div>
                ))}
              </fieldset>

              <Button
                type="submit"
                disabled={applyLoading}
                className="w-full flex justify-center items-center gap-2 mt-4 py-3 text-sm font-semibold"
              >
                {applyLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit OPEX Application
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* STEP 3: JOIN COMMUNITY / WHATSAPP */}
      {step === "whatsapp" && (
        <Card className="border border-border/60 bg-card/40 backdrop-blur-md max-w-xl w-full mx-auto overflow-hidden">
          <CardHeader className="text-center p-4 sm:p-6 pb-4">
            <div className="mx-auto h-12 w-12 rounded-full bg-green-500/10 text-green-400 flex items-center justify-center mb-3">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <CardTitle className="text-lg sm:text-xl font-bold text-foreground uppercase tracking-tight">
              Application Submitted!
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-1">
              Your OPEX volunteer application has been logged successfully.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-2 space-y-5 sm:space-y-6">
            {/* WhatsApp Link Box */}
            <div className="p-4 sm:p-5 border border-green-500/25 bg-green-500/5 rounded-xl flex flex-col items-center text-center space-y-4 shadow-sm hover:border-green-500/40 transition-all duration-300">
              <div className="space-y-1">
                <span className="text-[10px] text-green-400 font-bold uppercase tracking-wider bg-green-500/10 px-2 py-0.5 rounded-full border border-green-500/20">
                  Official WhatsApp Group
                </span>
                <h4 className="font-bold text-base text-foreground mt-2">
                  {settings.whatsappTitle}
                </h4>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  {settings.whatsappDescription}
                </p>
              </div>

              <a
                href={
                  config?.whatsappLink ||
                  "https://chat.whatsapp.com/EeEkwbw0LvxA0oOIVHIy1w?s=sh&p=i&mlu=0&ilr=0"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-6 py-3 rounded-lg bg-[#25D366] text-black hover:bg-[#20ba5a] font-bold text-sm transition-all duration-200 shadow-md shadow-[#25D366]/20 active:scale-95 cursor-pointer"
              >
                <svg className="h-4.5 w-4.5 fill-black" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.455L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.625 1.451 5.403.002 9.794-4.382 9.797-9.77.002-2.607-1.011-5.059-2.85-6.896-1.839-1.837-4.29-2.85-6.9-2.85-5.407 0-9.8 4.383-9.803 9.771-.001 1.517.404 3.005 1.171 4.298l.257.433-1.01 3.687 3.78-.992.433.256zM17.15 13.9c-.282-.141-1.664-.822-1.921-.916-.257-.094-.444-.141-.631.141-.188.282-.727.916-.89.1.1-.164-.163-.282-.5-.47-.423-.19-.747-.323-1.077-.591-.84-.683-1.488-1.516-1.745-1.961-.257-.445-.027-.686.196-.908.2-.2.443-.518.665-.777.223-.259.297-.445.445-.741.147-.297.074-.556-.037-.777-.111-.222-.916-2.207-1.255-3.023-.33-.794-.666-.687-.916-.7h-.783c-.282 0-.741.106-1.129.53-.388.424-1.48 1.447-1.48 3.529 0 2.082 1.517 4.092 1.728 4.375.212.283 2.984 4.557 7.23 6.388 1.01.436 1.8.697 2.413.892 1.014.322 1.938.277 2.668.169.814-.121 2.5-.822 2.852-1.621.352-.799.352-1.484.246-1.625-.105-.14-.388-.282-.67-.423z" />
                </svg>
                Join WhatsApp Group
              </a>
            </div>

            {/* Email Note Alert Box */}
            <div className="flex flex-col sm:flex-row items-start gap-3.5 p-4 rounded-xl border border-blue-500/25 bg-blue-500/5 text-sm text-blue-400 shadow-sm hover:border-blue-500/40 transition-all duration-300">
              <Mail className="h-5 w-5 shrink-0 text-blue-400 mt-0.5" />
              <div className="flex-1 space-y-1">
                <h4 className="font-bold text-foreground text-sm flex items-center gap-1.5">
                  📧 Keep an Eye on Your Mailbox!
                </h4>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  We will send updates, interview confirmation details, and next step instructions
                  directly to your registered email address. Make sure to check your spam/junk folder
                  as well so you don&apos;t miss anything.
                </p>
              </div>
            </div>

            {/* Next Step Action */}
            {settings.requireSlotBooking ? (
              <div className="pt-2">
                <Button
                  onClick={() => setStep("book")}
                  className="w-full h-11 flex justify-center items-center gap-2 text-xs font-bold uppercase tracking-wider"
                >
                  Proceed to Slot Booking <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="pt-2">
                <Link href="/">
                  <Button
                    variant="outline"
                    className="w-full h-11 flex justify-center items-center gap-2 text-xs font-bold uppercase tracking-wider"
                  >
                    Return to Home
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 4: BOOK INTERVIEW SLOT */}
      {step === "book" && settings.requireSlotBooking && (
        <div className="space-y-6">
          {bookingError && (
            <div className="flex items-center gap-2.5 p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-sm text-destructive-foreground">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{bookingError}</span>
            </div>
          )}

          {bookingSuccess && (
            <div className="flex items-center gap-2.5 p-3 rounded-lg border border-green-500/25 bg-green-500/10 text-sm text-green-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{bookingSuccess}</span>
            </div>
          )}

          {myBooking ? (
            <Card className="border border-green-500/25 bg-green-500/5 backdrop-blur-md">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 text-green-400">
                  <CheckCircle2 className="h-5 w-5" />
                  <CardTitle className="text-lg">Confirmed Booking Slot</CardTitle>
                </div>
                <CardDescription>
                  Your panel interview is scheduled and synced to your calendar.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4 border border-green-500/10 p-4 rounded-lg bg-green-500/5 text-sm">
                  <div>
                    <span className="text-xs text-muted-foreground block">Interview Date</span>
                    <span className="font-bold text-foreground">
                      {new Date(myBooking.dateTime).toLocaleDateString("en-IN", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Time Window</span>
                    <span className="font-bold text-foreground">
                      {formatTimeStr(myBooking.dateTime)} - {formatTimeStr(myBooking.endDateTime)}
                    </span>
                  </div>
                </div>

                {!config?.slotBooking?.isCurrentlyLive && (
                  <div className="flex items-center gap-2 p-3.5 rounded-lg border border-yellow-500/25 bg-yellow-500/10 text-sm text-yellow-400 mt-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Slot booking is currently closed. You cannot change or reschedule your slot.
                    </span>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <Button
                    variant="destructive"
                    onClick={handleCancelBooking}
                    disabled={bookingLoading || !config?.slotBooking?.isCurrentlyLive}
                    className="gap-2 w-full sm:w-auto h-10"
                  >
                    {bookingLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Cancel Booking Slot
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border border-border/60 bg-card/40 backdrop-blur-md">
              <CardHeader className="flex flex-row items-start sm:items-center justify-between gap-3 p-4 sm:p-6 pb-3">
                <div className="min-w-0">
                  <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-primary shrink-0" /> Select Time Slot
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    Select an available interview slot block below.
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={loadBookingInfo}
                  disabled={bookingLoading}
                  className="h-9 w-9 shrink-0"
                  aria-label="Refresh slots"
                >
                  <RefreshCw className={`h-4 w-4 ${bookingLoading ? "animate-spin" : ""}`} />
                </Button>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 pt-2 space-y-4">
                {!config?.slotBooking?.isCurrentlyLive && (
                  <div className="flex items-center gap-2 p-3.5 rounded-lg border border-yellow-500/25 bg-yellow-500/10 text-sm text-yellow-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>
                      Slot booking is currently closed by the administration. You cannot book or
                      change slots.
                    </span>
                  </div>
                )}
                {slots.length === 0 ? (
                  <div className="text-center py-8 text-sm text-muted-foreground font-semibold">
                    No active interview time slots generated at the moment. Please notify the
                    administrator.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {Object.entries(groupSlotsByDate()).map(([dateStr, dateSlots]) => {
                      const isExpanded = !!expandedDates[dateStr];
                      const dateObj = new Date(dateStr);
                      const formattedDate = dateObj.toLocaleDateString("en-IN", {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                      });
                      const slotsOpen = dateSlots.filter((s) => !s.isFull).length;

                      return (
                        <div
                          key={dateStr}
                          className="border border-border/40 rounded-lg overflow-hidden bg-card/10"
                        >
                          <div
                            onClick={() => toggleExpandDate(dateStr)}
                            className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-muted/10 transition-colors border-b border-border/20 bg-muted/5"
                          >
                            <div>
                              <h4 className="font-bold text-sm text-foreground">{formattedDate}</h4>
                              <span className="text-[10px] font-semibold text-muted-foreground block mt-0.5">
                                {slotsOpen} time block{slotsOpen !== 1 ? "s" : ""} available
                              </span>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 text-muted-foreground transition-transform ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </div>

                          {isExpanded && (
                            <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4 border-t border-border/10">
                              {dateSlots.map((s) => (
                                <button
                                  key={s.id}
                                  onClick={() => setSelectedSlotId(s.id)}
                                  disabled={
                                    s.isFull ||
                                    bookingLoading ||
                                    !config?.slotBooking?.isCurrentlyLive
                                  }
                                  className={`p-3.5 min-h-[60px] border rounded-lg text-left transition-all relative ${
                                    s.isFull
                                      ? "border-border opacity-40 cursor-not-allowed bg-muted/5"
                                      : selectedSlotId === s.id
                                        ? "border-primary bg-primary/10 ring-2 ring-primary/20 text-foreground"
                                        : "border-border/80 hover:border-primary/50 text-foreground"
                                  }`}
                                >
                                  <div className="font-bold text-sm">
                                    {formatTimeStr(s.dateTime)} - {formatTimeStr(s.endDateTime)}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground font-semibold mt-1">
                                    {s.availableSpots} / {s.maxStudents} seats open
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedSlotId && (
                  <div className="p-3.5 sm:p-4 border border-primary/20 rounded-lg bg-primary/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 sm:gap-4 mt-6">
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-foreground uppercase">Confirm Time Slot</h4>
                      <p className="text-xs text-muted-foreground mt-0.5 break-words">
                        Selected:{" "}
                        <span className="font-semibold text-primary">
                          {(() => {
                            const match = slots.find((s) => s.id === selectedSlotId);
                            if (!match) return "";
                            return `${new Date(match.dateTime).toLocaleDateString()} at ${formatTimeStr(match.dateTime)}`;
                          })()}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                      <Button
                        onClick={() => handleBookSlot(selectedSlotId)}
                        disabled={bookingLoading || !config?.slotBooking?.isCurrentlyLive}
                        className="gap-2 h-10 w-full sm:w-auto"
                      >
                        {bookingLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                        Confirm Slot <ArrowRight className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setSelectedSlotId(null)}
                        disabled={bookingLoading}
                        className="h-10 w-full sm:w-auto"
                      >
                        Dismiss
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card className="border border-border/40 bg-card/20 p-4">
            <h4 className="font-bold text-sm text-foreground flex items-center gap-1.5">
              📌 Booking Guidelines
            </h4>
            <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1 mt-2.5">
              <li>Candidates are balanced dynamically across Panel 1 to Panel 4.</li>
              <li>Each interview slot block has a default maximum capacity of 4 candidates.</li>
              <li>Ensure you have a reliable network connection prior to the interview session.</li>
            </ul>
          </Card>
        </div>
      )}

      {/* Domain Brochure Modal */}
      <Dialog open={isBrochureOpen} onOpenChange={setIsBrochureOpen}>
        <DialogContent
          className="max-w-4xl w-[95vw] h-auto sm:h-[80vh] md:h-[85vh] flex flex-col p-4 sm:p-5 gap-3 border border-border/80 bg-background/95 backdrop-blur-md"
          onClose={() => setIsBrochureOpen(false)}
        >
          <DialogHeader className="flex flex-row items-center justify-between pb-2 border-b border-border/40">
            <div>
              <DialogTitle className="text-base sm:text-lg font-bold flex items-center gap-2 text-primary">
                <FileText className="h-4 sm:h-5 w-4 sm:w-5" />
                IEEE Domain Recruitment Brochure
              </DialogTitle>
              <DialogDescription className="text-[11px] sm:text-xs">
                Explore the domains and details before choosing.
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Mobile view card */}
          <div className="sm:hidden flex flex-col items-center justify-center p-5 text-center bg-muted/5 rounded-lg border border-border/40 space-y-4 my-2">
            <div className="p-3 bg-primary/10 rounded-full text-primary">
              <FileText className="h-8 w-8 animate-pulse" />
            </div>
            <div className="space-y-1">
              <h4 className="font-semibold text-sm text-foreground">View Domain Brochure</h4>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                The brochure PDF contains detailed insights about all domains to help you choose.
              </p>
            </div>
            <div className="w-full flex flex-col gap-2 pt-2">
              <a
                href="/IEEE_Information_Brochure_Recruitment.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs shadow transition-all duration-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open PDF in New Tab
              </a>
              <a
                href="/IEEE_Information_Brochure_Recruitment.pdf"
                download="IEEE_Information_Brochure_Recruitment.pdf"
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-md bg-muted hover:bg-muted/80 text-foreground border border-border/60 font-semibold text-xs transition-all duration-200"
              >
                Download PDF Brochure
              </a>
            </div>
          </div>

          {/* Desktop/Tablet view */}
          <div className="hidden sm:flex flex-1 min-h-0 relative bg-muted/10 rounded-lg border border-border/50 overflow-hidden flex-col items-center justify-center">
            <div className="absolute top-3 right-3 z-10">
              <a
                href="/IEEE_Information_Brochure_Recruitment.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-background/90 hover:bg-background text-foreground border border-border/60 hover:border-border shadow-sm backdrop-blur-sm transition-all duration-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in New Tab
              </a>
            </div>

            <iframe
              src="/IEEE_Information_Brochure_Recruitment.pdf"
              className="w-full h-full border-0 rounded-md"
              title="IEEE Domain Recruitment Brochure"
            />
          </div>

          <div className="hidden sm:flex justify-between items-center text-[11px] sm:text-xs text-muted-foreground pt-1">
            <span>If the brochure is not loading, you can:</span>
            <div className="flex gap-4">
              <a
                href="/IEEE_Information_Brochure_Recruitment.pdf"
                download="IEEE_Information_Brochure_Recruitment.pdf"
                className="text-primary hover:underline font-semibold flex items-center gap-1"
              >
                Download PDF
              </a>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
