"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  BarChart3,
  Building2,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  Loader2,
  Mail,
  MessageSquareText,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Sheet,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import * as XLSX from "xlsx";

import { AdminShell } from "@/components/admin/admin-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Pagination, paginateItems } from "@/components/ui/pagination";
import { getProfile } from "@/services/auth";

const PAGE_SIZE = 15;

interface DailySubmission {
  date: string;
  count: number;
}

interface OpexAnalyticsStats {
  totalApplications: number;
  bookedCount: number;
  pendingBookingCount: number;
  sheetSyncedCount: number;
  uniqueBranchesCount: number;
  todayCount: number;
  domainCounts: Record<string, number>;
  firstPreferenceCounts: Record<string, number>;
  secondPreferenceCounts: Record<string, number>;
  thirdPreferenceCounts: Record<string, number>;
  branchCounts: Record<string, number>;
  dailySubmissions: DailySubmission[];
  uniqueDates: string[];
  uniqueDomains: string[];
  uniqueBranches: string[];
  uniqueFirstPreferences: string[];
}

interface OpexApplicant {
  id: string;
  userId: string;
  fullName: string;
  collegeEmail: string;
  contactNumber: string;
  branch: string;
  branchAndDivision: string;
  domains: string[];
  firstPreference: string;
  secondPreference: string;
  thirdPreference: string;
  aboutAndWhyIeee: string;
  skillsForDomain: string;
  ideaOrInitiative: string;
  additionalThoughts: string;
  customAnswers: Record<string, string>;
  campaign: string;
  googleSheetSynced: boolean;
  googleSheetSyncedAt: string | null;
  createdAt: string | null;
  submittedDate: string;
  submittedAtFormatted: string;
  bookingStatus: "BOOKED" | "PENDING_BOOKING";
  slotId: string | null;
  slotDate: string;
  slotTime: string;
  panel: string;
  allottedBy: "ADMIN" | "STUDENT" | "NONE";
  isAdminAllotted: boolean;
  bookedAt: string | null;
}

interface AvailableSlot {
  _id: string;
  dateTime: string;
  endDateTime: string;
  maxStudents: number;
  currentStudents: number;
  availableSpots: number;
  isFull: boolean;
}

type PreferenceTab = "first" | "second" | "third";

function formatDisplayDateKey(dateKey: string): string {
  const parts = dateKey.split("-");
  if (parts.length !== 3) return dateKey;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const d = new Date(Date.UTC(year, month, day));
  if (Number.isNaN(d.getTime())) return dateKey;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function formatSlotOptionLabel(slot: AvailableSlot): string {
  const start = new Date(slot.dateTime);
  const end = new Date(slot.endDateTime);
  const dateStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(start);
  const startTime = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(start);
  const endTime = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(end);
  const spotsLabel = slot.isFull
    ? "FULL"
    : `${slot.availableSpots}/${slot.maxStudents} spots left`;
  return `${dateStr} · ${startTime} - ${endTime} (${spotsLabel})`;
}

function formatCustomAnswersText(customAnswers: Record<string, string>): string {
  const entries = Object.entries(customAnswers || {});
  if (entries.length === 0) return "";
  return entries.map(([q, a]) => `${q}: ${a || "N/A"}`).join(" | ");
}

function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sortedEntries(counts: Record<string, number> | undefined): [string, number][] {
  if (!counts) return [];
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function ApplicantQAPanel({ applicant }: { applicant: OpexApplicant }) {
  const customEntries = Object.entries(applicant.customAnswers || {});

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 font-semibold text-primary">
          <MessageSquareText className="h-3.5 w-3.5" />
          OPEX Application Responses
        </span>
        {applicant.firstPreference && (
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
            1st: {applicant.firstPreference}
          </span>
        )}
        {applicant.secondPreference && (
          <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
            2nd: {applicant.secondPreference}
          </span>
        )}
        {applicant.thirdPreference && (
          <span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-300">
            3rd: {applicant.thirdPreference}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-lg border border-border/50 bg-background/60 p-3.5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
            1. About Yourself &amp; Why IEEE
          </p>
          <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
            {applicant.aboutAndWhyIeee || "Not provided"}
          </p>
        </div>

        <div className="rounded-lg border border-border/50 bg-background/60 p-3.5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
            2. Skills &amp; Qualities for Domain
          </p>
          <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
            {applicant.skillsForDomain || "Not provided"}
          </p>
        </div>

        <div className="rounded-lg border border-border/50 bg-background/60 p-3.5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
            3. Idea or Initiative for IEEE VIT Pune
          </p>
          <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
            {applicant.ideaOrInitiative || "Not provided"}
          </p>
        </div>

        <div className="rounded-lg border border-border/50 bg-background/60 p-3.5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
            4. Additional Thoughts
          </p>
          <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
            {applicant.additionalThoughts || "Not provided"}
          </p>
        </div>
      </div>

      {customEntries.length > 0 && (
        <div className="rounded-lg border border-primary/25 bg-primary/5 p-3.5 space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            Additional Custom Questions ({customEntries.length})
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {customEntries.map(([question, answer]) => (
              <div
                key={question}
                className="rounded-md border border-border/40 bg-background/70 p-3 space-y-1"
              >
                <p className="text-[11px] font-semibold text-muted-foreground break-words">
                  {question}
                </p>
                <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words">
                  {answer || "Not provided"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminInterviewAnalyticsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [stats, setStats] = useState<OpexAnalyticsStats | null>(null);
  const [applicants, setApplicants] = useState<OpexApplicant[]>([]);

  // Visual chart tab state
  const [preferenceTab, setPreferenceTab] = useState<PreferenceTab>("first");

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [selectedDomain, setSelectedDomain] = useState("");
  const [selectedFirstPref, setSelectedFirstPref] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");

  // Table pagination & expansion
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Manual Slot Allotment dialog state
  const [allotDialogOpen, setAllotDialogOpen] = useState(false);
  const [selectedApplicant, setSelectedApplicant] = useState<OpexApplicant | null>(null);
  const [availableSlots, setAvailableSlots] = useState<AvailableSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [allotting, setAllotting] = useState(false);
  const [allotError, setAllotError] = useState<string | null>(null);
  const [allotSuccess, setAllotSuccess] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/admin/interview-analytics", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMessage(data.message || "Failed to load OPEX analytics.");
        return;
      }
      setStats(data.stats || null);
      setApplicants(Array.isArray(data.applicants) ? data.applicants : []);
    } catch (err) {
      console.error("Failed to fetch OPEX analytics:", err);
      setErrorMessage("Network error while loading OPEX analytics.");
    } finally {
      if (isRefresh) setRefreshing(false);
    }
  }, []);

  const fetchAvailableSlots = useCallback(async () => {
    setSlotsLoading(true);
    try {
      const res = await fetch("/api/admin/allot-slot", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.slots)) {
        setAvailableSlots(data.slots);
      } else {
        setAvailableSlots([]);
      }
    } catch (err) {
      console.error("Failed to fetch slots:", err);
      setAvailableSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const profile = await getProfile();
        if (!mounted) return;
        if (!profile.success || !profile.user) {
          router.push("/login");
          return;
        }
        if (profile.user.role !== "ADMIN") {
          router.push("/dashboard?error=forbidden");
          return;
        }
        await fetchAnalytics(false);
      } catch (err) {
        console.error("Analytics init failed:", err);
        if (mounted) setErrorMessage("Failed to verify admin session.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [router, fetchAnalytics]);

  const filteredApplicants = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return applicants.filter((app) => {
      if (q) {
        const matchesSearch =
          app.fullName.toLowerCase().includes(q) ||
          app.collegeEmail.toLowerCase().includes(q) ||
          app.contactNumber.toLowerCase().includes(q) ||
          app.branch.toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }
      if (selectedBranch && app.branch !== selectedBranch) return false;
      if (selectedDomain && !app.domains.includes(selectedDomain)) return false;
      if (selectedFirstPref && app.firstPreference !== selectedFirstPref) return false;
      if (selectedStatus) {
        if (selectedStatus === "BOOKED" && app.bookingStatus !== "BOOKED") return false;
        if (selectedStatus === "PENDING_BOOKING" && app.bookingStatus !== "PENDING_BOOKING") {
          return false;
        }
        if (
          selectedStatus === "ADMIN_ALLOTTED" &&
          !(app.bookingStatus === "BOOKED" && app.isAdminAllotted)
        ) {
          return false;
        }
        if (
          selectedStatus === "SELF_BOOKED" &&
          !(app.bookingStatus === "BOOKED" && !app.isAdminAllotted)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    applicants,
    searchQuery,
    selectedBranch,
    selectedDomain,
    selectedFirstPref,
    selectedStatus,
  ]);

  useEffect(() => {
    setPage(1);
    setExpandedId(null);
  }, [searchQuery, selectedBranch, selectedDomain, selectedFirstPref, selectedStatus]);

  const activeFilterCount = [
    searchQuery.trim(),
    selectedBranch,
    selectedDomain,
    selectedFirstPref,
    selectedStatus,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedBranch("");
    setSelectedDomain("");
    setSelectedFirstPref("");
    setSelectedStatus("");
  };

  const paginatedApplicants = useMemo(
    () => paginateItems(filteredApplicants, page, PAGE_SIZE),
    [filteredApplicants, page]
  );

  // Derived breakdown lists
  const domainBreakdown = useMemo(() => sortedEntries(stats?.domainCounts), [stats?.domainCounts]);
  const branchBreakdown = useMemo(() => sortedEntries(stats?.branchCounts), [stats?.branchCounts]);
  const preferenceBreakdown = useMemo(() => {
    if (!stats) return [];
    if (preferenceTab === "first") return sortedEntries(stats.firstPreferenceCounts);
    if (preferenceTab === "second") return sortedEntries(stats.secondPreferenceCounts);
    return sortedEntries(stats.thirdPreferenceCounts);
  }, [stats, preferenceTab]);

  const topFirstPreference = useMemo(() => {
    const first = sortedEntries(stats?.firstPreferenceCounts)[0];
    return first ? { name: first[0], count: first[1] } : null;
  }, [stats?.firstPreferenceCounts]);

  const dailySubmissions = stats?.dailySubmissions || [];
  const maxDailyCount = useMemo(
    () => dailySubmissions.reduce((max, item) => Math.max(max, item.count), 0),
    [dailySubmissions]
  );

  const totalApps = stats?.totalApplications || 0;
  const bookedPct = totalApps > 0 ? Math.round(((stats?.bookedCount || 0) / totalApps) * 100) : 0;
  const syncedPct =
    totalApps > 0 ? Math.round(((stats?.sheetSyncedCount || 0) / totalApps) * 100) : 0;

  // Export helpers
  const buildExportRows = useCallback(() => {
    return filteredApplicants.map((app, index) => ({
      "Sr No": index + 1,
      "Submitted At": app.submittedAtFormatted,
      "Full Name": app.fullName,
      "College Email": app.collegeEmail,
      "Contact Number": app.contactNumber,
      Branch: app.branch,
      "Selected Domains": app.domains.join(", "),
      "1st Preference": app.firstPreference || "",
      "2nd Preference": app.secondPreference || "",
      "3rd Preference": app.thirdPreference || "",
      "Booking Status": app.bookingStatus === "BOOKED" ? "BOOKED" : "PENDING BOOKING",
      "Interview Date": app.slotDate,
      "Time Slot": app.slotTime,
      Panel: app.panel,
      "Allotted By": app.allottedBy,
      "Google Sheet Synced": app.googleSheetSynced ? "Yes" : "No",
      "About & Why IEEE": app.aboutAndWhyIeee,
      "Skills for Domain": app.skillsForDomain,
      "Idea / Initiative": app.ideaOrInitiative,
      "Additional Thoughts": app.additionalThoughts,
      "Custom Answers": formatCustomAnswersText(app.customAnswers),
    }));
  }, [filteredApplicants]);

  const getExportFilename = (ext: "xlsx" | "csv") => {
    const today = new Date().toISOString().slice(0, 10);
    return `OPEX_FY_Submissions_${filteredApplicants.length}_${today}.${ext}`;
  };

  const handleExportExcel = () => {
    if (filteredApplicants.length === 0) return;
    const rows = buildExportRows();
    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet["!cols"] = [
      { wch: 7 },  // Sr No
      { wch: 22 }, // Submitted At
      { wch: 24 }, // Full Name
      { wch: 30 }, // Email
      { wch: 15 }, // Phone
      { wch: 34 }, // Branch
      { wch: 30 }, // Domains
      { wch: 20 }, // 1st Pref
      { wch: 20 }, // 2nd Pref
      { wch: 20 }, // 3rd Pref
      { wch: 16 }, // Booking Status
      { wch: 14 }, // Interview Date
      { wch: 22 }, // Time Slot
      { wch: 10 }, // Panel
      { wch: 12 }, // Allotted By
      { wch: 18 }, // Sheet Synced
      { wch: 42 }, // About & Why IEEE
      { wch: 42 }, // Skills
      { wch: 42 }, // Idea
      { wch: 32 }, // Additional Thoughts
      { wch: 36 }, // Custom Answers
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "OPEX Submissions");
    XLSX.writeFile(workbook, getExportFilename("xlsx"));
  };

  const handleExportCSV = () => {
    if (filteredApplicants.length === 0) return;
    const rows = buildExportRows();
    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.map(csvEscape).join(","),
      ...rows.map((row) =>
        headers.map((h) => csvEscape(row[h as keyof typeof row])).join(",")
      ),
    ];
    const blob = new Blob([`\uFEFF${csvLines.join("\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = getExportFilename("csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Manual Slot Allotment handlers
  const openManualAllotDialog = async (applicant: OpexApplicant) => {
    setSelectedApplicant(applicant);
    setSelectedSlotId("");
    setAllotError(null);
    setAllotSuccess(null);
    setAllotDialogOpen(true);
    await fetchAvailableSlots();
  };

  const handleConfirmManualAllot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApplicant || !selectedSlotId) {
      setAllotError("Please select an available interview slot.");
      return;
    }

    setAllotting(true);
    setAllotError(null);
    setAllotSuccess(null);

    try {
      const res = await fetch("/api/admin/allot-slot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentEmail: selectedApplicant.collegeEmail,
          slotId: selectedSlotId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAllotSuccess(data.message || "Slot allotted successfully.");
        await Promise.all([fetchAnalytics(false), fetchAvailableSlots()]);
      } else {
        setAllotError(data.message || "Failed to allot interview slot.");
      }
    } catch (err) {
      console.error("Manual slot allotment error:", err);
      setAllotError("Network error while allotting interview slot.");
    } finally {
      setAllotting(false);
    }
  };

  const headerActions = (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => fetchAnalytics(true)}
        disabled={refreshing || loading}
        className="h-9 gap-1.5 text-xs font-semibold"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
        Refresh
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleExportCSV}
        disabled={filteredApplicants.length === 0}
        className="h-9 gap-1.5 text-xs font-semibold"
      >
        <Download className="h-3.5 w-3.5" />
        CSV
      </Button>
      <Button
        type="button"
        size="sm"
        onClick={handleExportExcel}
        disabled={filteredApplicants.length === 0}
        className="h-9 gap-1.5 text-xs font-semibold"
      >
        <FileSpreadsheet className="h-3.5 w-3.5" />
        Export Excel
      </Button>
    </>
  );

  return (
    <AdminShell
      title="OPEX Recruitment Analytics"
      subtitle="Live First-Year (FY) OPEX form submissions, domain preferences, branch distribution, Google Sheet sync status, and interview slot tracking."
      actions={headerActions}
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm font-medium">Loading OPEX recruitment analytics...</p>
        </div>
      ) : errorMessage ? (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-foreground">Unable to load analytics</p>
                <p className="text-xs text-muted-foreground mt-0.5">{errorMessage}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fetchAnalytics(true)}
              className="shrink-0"
            >
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6 min-w-0">
          {/* 1. Top KPI Stat Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <Card className="bg-card/50 border-border/60 backdrop-blur-sm">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Total OPEX Submissions
                  </span>
                  <div className="rounded-lg bg-primary/15 p-2 text-primary shrink-0">
                    <Users className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                    {stats?.totalApplications ?? 0}
                  </p>
                  <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    +{stats?.todayCount ?? 0} today
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Across {stats?.uniqueDomains.length ?? 0} active domain
                  {(stats?.uniqueDomains.length ?? 0) === 1 ? "" : "s"}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border/60 backdrop-blur-sm">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Booked vs Pending
                  </span>
                  <div className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400 shrink-0">
                    <CalendarCheck2 className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-emerald-400">
                    {stats?.bookedCount ?? 0}
                  </p>
                  <span className="text-xs font-medium text-muted-foreground">
                    / {stats?.pendingBookingCount ?? 0} pending
                  </span>
                </div>
                <div className="mt-2.5 space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/50">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${bookedPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{bookedPct}% slots booked</p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border/60 backdrop-blur-sm">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Top 1st Preference
                  </span>
                  <div className="rounded-lg bg-amber-500/15 p-2 text-amber-400 shrink-0">
                    <Award className="h-4 w-4" />
                  </div>
                </div>
                <p
                  className="mt-3 text-base sm:text-lg font-bold tracking-tight text-foreground truncate"
                  title={topFirstPreference?.name || "N/A"}
                >
                  {topFirstPreference?.name || "No data yet"}
                </p>
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  {topFirstPreference
                    ? `${topFirstPreference.count} applicant${topFirstPreference.count === 1 ? "" : "s"} (${
                        totalApps > 0
                          ? Math.round((topFirstPreference.count / totalApps) * 100)
                          : 0
                      }%)`
                    : "Waiting for OPEX submissions"}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border/60 backdrop-blur-sm">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Branches Represented
                  </span>
                  <div className="rounded-lg bg-violet-500/15 p-2 text-violet-400 shrink-0">
                    <Building2 className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                  {stats?.uniqueBranchesCount ?? 0}
                </p>
                <p className="mt-1.5 text-[11px] text-muted-foreground truncate">
                  {branchBreakdown[0]
                    ? `Top: ${branchBreakdown[0][0]}`
                    : "No branches recorded yet"}
                </p>
              </CardContent>
            </Card>

            <Card className="bg-card/50 border-border/60 backdrop-blur-sm sm:col-span-2 lg:col-span-1">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Google Sheet Synced
                  </span>
                  <div className="rounded-lg bg-cyan-500/15 p-2 text-cyan-400 shrink-0">
                    <Sheet className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-cyan-400">
                    {stats?.sheetSyncedCount ?? 0}
                  </p>
                  <span className="text-xs font-medium text-muted-foreground">
                    / {totalApps} synced
                  </span>
                </div>
                <div className="mt-2.5 space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/50">
                    <div
                      className="h-full rounded-full bg-cyan-500 transition-all duration-500"
                      style={{ width: `${syncedPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{syncedPct}% synced to Sheets</p>
                </div>
              </CardContent>
            </Card>
          </section>

          {/* 2. Visual Breakdown Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {/* Domain Demand */}
            <Card className="bg-card/50 border-border/60 backdrop-blur-sm min-w-0">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                      <Layers className="h-4 w-4 text-primary shrink-0" />
                      Domain Demand (All Selected Domains)
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      Total selections across all OPEX applications. Click a bar to filter.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {domainBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    No domain selections recorded yet.
                  </p>
                ) : (
                  domainBreakdown.map(([domain, count]) => {
                    const maxVal = domainBreakdown[0]?.[1] || 1;
                    const barWidth = Math.max(4, Math.round((count / maxVal) * 100));
                    const sharePct = totalApps > 0 ? Math.round((count / totalApps) * 100) : 0;
                    const isSelected = selectedDomain === domain;
                    return (
                      <button
                        key={domain}
                        type="button"
                        onClick={() =>
                          setSelectedDomain((prev) => (prev === domain ? "" : domain))
                        }
                        className={`w-full text-left rounded-lg p-2 -mx-2 transition-colors ${
                          isSelected
                            ? "bg-primary/15 ring-1 ring-primary/40"
                            : "hover:bg-muted/30"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <span className="font-semibold text-foreground break-words min-w-0">
                            {domain}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            <strong className="text-foreground">{count}</strong> ({sharePct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted/40">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-primary to-sky-400 transition-all duration-500"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Preference Breakdown (1st / 2nd / 3rd Toggle) */}
            <Card className="bg-card/50 border-border/60 backdrop-blur-sm min-w-0">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-emerald-400 shrink-0" />
                      Domain Preference Breakdown
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      Switch between 1st, 2nd, and 3rd domain preference counts.
                    </CardDescription>
                  </div>
                  <div className="inline-flex rounded-lg border border-border/60 bg-background/60 p-0.5 shrink-0 self-start sm:self-auto">
                    {(
                      [
                        { id: "first", label: "1st Pref" },
                        { id: "second", label: "2nd Pref" },
                        { id: "third", label: "3rd Pref" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreferenceTab(tab.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          preferenceTab === tab.id
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {preferenceBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    No {preferenceTab} preference selections recorded yet.
                  </p>
                ) : (
                  preferenceBreakdown.map(([pref, count]) => {
                    const maxVal = preferenceBreakdown[0]?.[1] || 1;
                    const barWidth = Math.max(4, Math.round((count / maxVal) * 100));
                    const totalForTab = preferenceBreakdown.reduce((sum, [, c]) => sum + c, 0);
                    const sharePct =
                      totalForTab > 0 ? Math.round((count / totalForTab) * 100) : 0;
                    const isFilterable = preferenceTab === "first";
                    const isSelected = isFilterable && selectedFirstPref === pref;
                    const barGradient =
                      preferenceTab === "first"
                        ? "from-emerald-500 to-teal-400"
                        : preferenceTab === "second"
                        ? "from-sky-500 to-cyan-400"
                        : "from-violet-500 to-fuchsia-400";

                    return (
                      <button
                        key={pref}
                        type="button"
                        disabled={!isFilterable}
                        onClick={() => {
                          if (!isFilterable) return;
                          setSelectedFirstPref((prev) => (prev === pref ? "" : pref));
                        }}
                        className={`w-full text-left rounded-lg p-2 -mx-2 transition-colors ${
                          isSelected
                            ? "bg-emerald-500/15 ring-1 ring-emerald-500/40"
                            : isFilterable
                            ? "hover:bg-muted/30"
                            : "cursor-default"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <span className="font-semibold text-foreground break-words min-w-0">
                            {pref}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            <strong className="text-foreground">{count}</strong> ({sharePct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted/40">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-all duration-500`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Branch Distribution */}
            <Card className="bg-card/50 border-border/60 backdrop-blur-sm min-w-0">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-violet-400 shrink-0" />
                  Branch Distribution
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Applications grouped by academic branch. Click a branch to filter.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {branchBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    No branch data recorded yet.
                  </p>
                ) : (
                  branchBreakdown.map(([branch, count]) => {
                    const maxVal = branchBreakdown[0]?.[1] || 1;
                    const barWidth = Math.max(4, Math.round((count / maxVal) * 100));
                    const sharePct = totalApps > 0 ? Math.round((count / totalApps) * 100) : 0;
                    const isSelected = selectedBranch === branch;
                    return (
                      <button
                        key={branch}
                        type="button"
                        onClick={() =>
                          setSelectedBranch((prev) => (prev === branch ? "" : branch))
                        }
                        className={`w-full text-left rounded-lg p-2 -mx-2 transition-colors ${
                          isSelected
                            ? "bg-violet-500/15 ring-1 ring-violet-500/40"
                            : "hover:bg-muted/30"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 text-xs mb-1.5">
                          <span className="font-semibold text-foreground break-words min-w-0 leading-snug">
                            {branch}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            <strong className="text-foreground">{count}</strong> ({sharePct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted/40">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400 transition-all duration-500"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Daily Submission Trend */}
            <Card className="bg-card/50 border-border/60 backdrop-blur-sm min-w-0">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-cyan-400 shrink-0" />
                  Daily Submission Trend
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Chronological OPEX form submissions per day (IST).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
                {dailySubmissions.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    No submission timestamps recorded yet.
                  </p>
                ) : (
                  dailySubmissions.map((entry) => {
                    const barWidth =
                      maxDailyCount > 0
                        ? Math.max(6, Math.round((entry.count / maxDailyCount) * 100))
                        : 0;
                    return (
                      <div key={entry.date} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-foreground flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            {formatDisplayDateKey(entry.date)}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-cyan-400">
                            {entry.count} submission{entry.count === 1 ? "" : "s"}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/40">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </section>

          {/* 3. Search, Filter & Export Bar */}
          <Card className="bg-card/50 border-border/60 backdrop-blur-sm">
            <CardContent className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-primary shrink-0" />
                  <h2 className="text-sm font-bold text-foreground">
                    Filter &amp; Export OPEX Submissions
                  </h2>
                  <span className="rounded-full bg-muted/60 px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    {filteredApplicants.length} of {applicants.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeFilterCount > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={resetFilters}
                      className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Filters ({activeFilterCount})
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportCSV}
                    disabled={filteredApplicants.length === 0}
                    className="h-8 gap-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleExportExcel}
                    disabled={filteredApplicants.length === 0}
                    className="h-8 gap-1.5 text-xs font-semibold"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Export Excel (.xlsx)
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* Search */}
                <div className="relative sm:col-span-2 lg:col-span-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, email, phone..."
                    className="pl-9 h-9 text-xs bg-background/60"
                  />
                </div>

                {/* Branch Filter */}
                <select
                  aria-label="Filter by Branch"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background/60 px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">All Branches</option>
                  {(stats?.uniqueBranches || []).map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>

                {/* Domain Filter */}
                <select
                  aria-label="Filter by Domain"
                  value={selectedDomain}
                  onChange={(e) => setSelectedDomain(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background/60 px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">All Selected Domains</option>
                  {(stats?.uniqueDomains || []).map((domain) => (
                    <option key={domain} value={domain}>
                      {domain}
                    </option>
                  ))}
                </select>

                {/* 1st Preference Filter */}
                <select
                  aria-label="Filter by 1st Preference"
                  value={selectedFirstPref}
                  onChange={(e) => setSelectedFirstPref(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background/60 px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">All 1st Preferences</option>
                  {(stats?.uniqueFirstPreferences || []).map((pref) => (
                    <option key={pref} value={pref}>
                      {pref}
                    </option>
                  ))}
                </select>

                {/* Booking Status Filter */}
                <select
                  aria-label="Filter by Booking Status"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background/60 px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">All Booking Statuses</option>
                  <option value="BOOKED">Booked (All)</option>
                  <option value="PENDING_BOOKING">Pending Booking</option>
                  <option value="SELF_BOOKED">Self Booked (Student)</option>
                  <option value="ADMIN_ALLOTTED">Allotted by Admin</option>
                </select>
              </div>
            </CardContent>
          </Card>

          {/* 4. Responsive OPEX Submissions Table (Desktop) + Stacked Cards (Mobile/Tablet) */}
          <Card className="bg-card/50 border-border/60 backdrop-blur-sm overflow-hidden">
            <CardHeader className="pb-3 border-b border-border/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    OPEX Submissions Directory
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Expand any applicant to read full Q&amp;A responses or manually allot an interview slot.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            {filteredApplicants.length === 0 ? (
              <CardContent className="py-16 text-center space-y-2">
                <Users className="h-8 w-8 text-muted-foreground/50 mx-auto" />
                <p className="text-sm font-semibold text-foreground">
                  No OPEX submissions match your current filters
                </p>
                <p className="text-xs text-muted-foreground">
                  {applicants.length === 0
                    ? "Submissions will appear here automatically as FY students apply."
                    : "Try clearing one or more filters to view all applicants."}
                </p>
                {activeFilterCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={resetFilters}
                    className="mt-2"
                  >
                    Reset Filters
                  </Button>
                )}
              </CardContent>
            ) : (
              <>
                {/* Mobile & Tablet Stacked Cards (< lg) */}
                <div className="lg:hidden divide-y divide-border/40">
                  {paginatedApplicants.map((app) => {
                    const isExpanded = expandedId === app.id;
                    return (
                      <div key={app.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-foreground break-words">
                              {app.fullName}
                            </p>
                            <p className="text-xs text-muted-foreground break-all flex items-center gap-1 mt-0.5">
                              <Mail className="h-3 w-3 shrink-0" />
                              {app.collegeEmail}
                            </p>
                            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                              <Phone className="h-3 w-3 shrink-0" />
                              {app.contactNumber}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            {app.bookingStatus === "BOOKED" ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Booked
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                                <Clock className="h-3 w-3" />
                                Pending
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                app.googleSheetSynced
                                  ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                                  : "bg-muted/60 text-muted-foreground border border-border/50"
                              }`}
                            >
                              <Sheet className="h-2.5 w-2.5" />
                              {app.googleSheetSynced ? "Synced" : "Unsynced"}
                            </span>
                          </div>
                        </div>

                        <div className="text-xs text-muted-foreground space-y-1.5">
                          <p className="break-words">
                            <span className="font-semibold text-foreground/80">Branch:</span>{" "}
                            {app.branch}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {app.domains.map((dom) => (
                              <span
                                key={dom}
                                className="rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
                              >
                                {dom}
                              </span>
                            ))}
                          </div>
                          {app.firstPreference && (
                            <p className="text-[11px]">
                              <span className="font-semibold text-emerald-400">1st Pref:</span>{" "}
                              {app.firstPreference}
                              {app.secondPreference ? ` · 2nd: ${app.secondPreference}` : ""}
                              {app.thirdPreference ? ` · 3rd: ${app.thirdPreference}` : ""}
                            </p>
                          )}
                          {app.bookingStatus === "BOOKED" && (
                            <div className="rounded-md border border-border/50 bg-background/50 px-2.5 py-1.5 text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-semibold text-foreground">{app.slotDate}</span>
                              <span>{app.slotTime}</span>
                              <span className="text-primary font-semibold">{app.panel}</span>
                              <span className="text-muted-foreground">
                                ({app.isAdminAllotted ? "Admin" : "Student"})
                              </span>
                            </div>
                          )}
                          <p className="text-[11px] text-muted-foreground/80">
                            Submitted: {app.submittedAtFormatted}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setExpandedId(isExpanded ? null : app.id)}
                            className="h-8 gap-1.5 text-xs flex-1 sm:flex-none"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" />
                                Hide Q&amp;A
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                View Q&amp;A
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant={app.bookingStatus === "BOOKED" ? "secondary" : "default"}
                            size="sm"
                            onClick={() => openManualAllotDialog(app)}
                            className="h-8 gap-1.5 text-xs flex-1 sm:flex-none"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            {app.bookingStatus === "BOOKED" ? "Reassign Slot" : "Allot Slot"}
                          </Button>
                        </div>

                        {isExpanded && (
                          <div className="pt-3 border-t border-border/40">
                            <ApplicantQAPanel applicant={app} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (lg+) */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border/50 bg-muted/20 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        <th className="py-3 px-4">Applicant</th>
                        <th className="py-3 px-4">Branch</th>
                        <th className="py-3 px-4">Domains &amp; Preferences</th>
                        <th className="py-3 px-4">Interview Slot</th>
                        <th className="py-3 px-4">Sheet</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40 text-xs">
                      {paginatedApplicants.map((app) => {
                        const isExpanded = expandedId === app.id;
                        return (
                          <React.Fragment key={app.id}>
                            <tr
                              className={`transition-colors ${
                                isExpanded ? "bg-primary/5" : "hover:bg-muted/20"
                              }`}
                            >
                              <td className="py-3.5 px-4 align-top max-w-[260px]">
                                <p className="font-bold text-sm text-foreground break-words">
                                  {app.fullName}
                                </p>
                                <p className="text-muted-foreground break-all mt-0.5">
                                  {app.collegeEmail}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] text-muted-foreground/90">
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {app.contactNumber}
                                  </span>
                                  <span>{app.submittedAtFormatted}</span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 align-top max-w-[220px]">
                                <span className="font-medium text-foreground/90 break-words leading-snug">
                                  {app.branch}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 align-top max-w-[300px]">
                                <div className="flex flex-wrap gap-1.5">
                                  {app.domains.map((dom) => (
                                    <span
                                      key={dom}
                                      className="rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
                                    >
                                      {dom}
                                    </span>
                                  ))}
                                </div>
                                {(app.firstPreference ||
                                  app.secondPreference ||
                                  app.thirdPreference) && (
                                  <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                                    {app.firstPreference && (
                                      <span>
                                        <strong className="text-emerald-400">1st:</strong>{" "}
                                        {app.firstPreference}
                                      </span>
                                    )}
                                    {app.secondPreference && (
                                      <span>
                                        <strong className="text-sky-400">2nd:</strong>{" "}
                                        {app.secondPreference}
                                      </span>
                                    )}
                                    {app.thirdPreference && (
                                      <span>
                                        <strong className="text-violet-400">3rd:</strong>{" "}
                                        {app.thirdPreference}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top whitespace-nowrap">
                                {app.bookingStatus === "BOOKED" ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Booked
                                      </span>
                                      <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                                        {app.isAdminAllotted ? "Admin" : "Self"}
                                      </span>
                                    </div>
                                    <p className="font-semibold text-foreground">{app.slotDate}</p>
                                    <p className="text-[11px] text-muted-foreground">
                                      {app.slotTime} ·{" "}
                                      <span className="text-primary font-semibold">
                                        {app.panel}
                                      </span>
                                    </p>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                                    <Clock className="h-3 w-3" />
                                    Pending Booking
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4 align-top whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                    app.googleSheetSynced
                                      ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                                      : "bg-muted/60 text-muted-foreground border border-border/50"
                                  }`}
                                >
                                  <Sheet className="h-3 w-3" />
                                  {app.googleSheetSynced ? "Synced" : "Pending"}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setExpandedId(isExpanded ? null : app.id)}
                                    className="h-8 gap-1 text-xs"
                                  >
                                    {isExpanded ? (
                                      <>
                                        <ChevronUp className="h-3.5 w-3.5" />
                                        Hide Q&amp;A
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="h-3.5 w-3.5" />
                                        Q&amp;A
                                      </>
                                    )}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant={
                                      app.bookingStatus === "BOOKED" ? "secondary" : "default"
                                    }
                                    size="sm"
                                    onClick={() => openManualAllotDialog(app)}
                                    className="h-8 gap-1 text-xs"
                                  >
                                    <CalendarPlus className="h-3.5 w-3.5" />
                                    {app.bookingStatus === "BOOKED" ? "Reassign" : "Allot Slot"}
                                  </Button>
                                </div>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr className="bg-muted/10">
                                <td colSpan={6} className="p-5">
                                  <ApplicantQAPanel applicant={app} />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={filteredApplicants.length}
                  onPageChange={setPage}
                  className="px-4 py-3"
                />
              </>
            )}
          </Card>
        </div>
      )}

      {/* Manual Slot Allotment Dialog */}
      <Dialog open={allotDialogOpen} onOpenChange={setAllotDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <CalendarPlus className="h-4 w-4 text-primary" />
              {selectedApplicant?.bookingStatus === "BOOKED"
                ? "Reassign Interview Slot"
                : "Manual Interview Slot Allotment"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Assign an active interview slot directly to this OPEX applicant.
            </DialogDescription>
          </DialogHeader>

          {selectedApplicant && (
            <form onSubmit={handleConfirmManualAllot} className="space-y-4">
              <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 text-xs space-y-1">
                <p className="font-bold text-sm text-foreground">{selectedApplicant.fullName}</p>
                <p className="text-muted-foreground break-all">{selectedApplicant.collegeEmail}</p>
                <p className="text-muted-foreground">Branch: {selectedApplicant.branch}</p>
                {selectedApplicant.bookingStatus === "BOOKED" && (
                  <p className="text-emerald-400 font-medium pt-1">
                    Current Slot: {selectedApplicant.slotDate} · {selectedApplicant.slotTime} (
                    {selectedApplicant.panel})
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="manual-slot-select" className="text-xs font-semibold">
                  Select Available Interview Slot
                </Label>
                {slotsLoading ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-3">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    Loading active interview slots...
                  </div>
                ) : availableSlots.length === 0 ? (
                  <p className="text-xs text-amber-400 py-2">
                    No active interview slots found. Create slots in the CMS Console first.
                  </p>
                ) : (
                  <select
                    id="manual-slot-select"
                    value={selectedSlotId}
                    onChange={(e) => setSelectedSlotId(e.target.value)}
                    required
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">-- Choose an interview slot --</option>
                    {availableSlots.map((slot) => (
                      <option key={slot._id} value={slot._id} disabled={slot.isFull}>
                        {formatSlotOptionLabel(slot)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {allotError && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{allotError}</span>
                </div>
              )}

              {allotSuccess && (
                <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{allotSuccess}</span>
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAllotDialogOpen(false)}
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={allotting || slotsLoading || !selectedSlotId}
                  className="gap-1.5"
                >
                  {allotting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Allotment
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
