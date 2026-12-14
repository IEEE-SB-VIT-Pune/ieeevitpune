export interface ScheduleWindowConfig {
  isLive: boolean;
  mode: "MANUAL" | "AUTOMATIC";
  start: string | null;
  end: string | null;
  isCurrentlyLive?: boolean;
}

export interface CustomQuestionConfig {
  id: string;
  label: string;
  placeholder: string;
  required: boolean;
}

export interface OpexSettingsConfig {
  recruitmentPortalEnabled: boolean;
  campaignTag: string;
  portalTitle: string;
  portalSubtitle: string;
  bubbleTitle: string;
  bubbleSubtitle: string;
  showFloatingBubble: boolean;
  showNavbarLink: boolean;
  showPoster: boolean;
  showBrochureButton: boolean;
  requireEmailOtp: boolean;
  requireSlotBooking: boolean;
  blockOnGoogleTokenExpiry: boolean;
  closedPortalMessage: string;
  closedFormMessage: string;
  closedBookingMessage: string;
  whatsappTitle: string;
  whatsappDescription: string;
  // Section 1
  section1Title: string;
  labelFullName: string;
  labelBranch: string;
  labelContactNumber: string;
  labelCollegeEmail: string;
  branches: string[];
  // Section 2
  section2Title: string;
  labelDomainsQuestion: string;
  labelRankingQuestion: string;
  domains: string[];
  maxDomainsSelectable: number;
  enablePreferenceRanking: boolean;
  requireSecondPreference: boolean;
  requireThirdPreference: boolean;
  // Section 3
  section3Title: string;
  labelAboutAndWhyIeee: string;
  labelSkillsForDomain: string;
  labelIdeaOrInitiative: string;
  labelAdditionalThoughts: string;
  requireAboutAndWhyIeee: boolean;
  requireSkillsForDomain: boolean;
  requireIdeaOrInitiative: boolean;
  requireAdditionalThoughts: boolean;
  // Dynamic extra questions
  customQuestions: CustomQuestionConfig[];
}

export interface RecruitmentPublicConfig {
  interviewForm: ScheduleWindowConfig;
  slotBooking: ScheduleWindowConfig;
  whatsappLink: string;
  opexSettings: OpexSettingsConfig;
}

export const DEFAULT_BRANCHES: string[] = [
  "Artificial Intelligence & Data Science",
  "Civil Engineering",
  "Computer Engineering",
  "Computer Engineering (Software Engineering)",
  "Computer Science & Engineering (AI)",
  "Computer Science and Engineering (AI & ML)",
  "Computer Science and Engineering (Data Science)",
  "Computer Science & Engineering (IoT and Cyber Security Including Blockchain Technology)",
  "Electronics and Telecommunication Engineering",
  "Information Technology",
  "Instrumentation Engineering",
  "Mechanical Engineering",
  "Others",
];

export const DEFAULT_OPEX_SETTINGS: OpexSettingsConfig = {
  recruitmentPortalEnabled: true,
  campaignTag: "OPEX_FY",
  portalTitle: "IEEE OPEX Recruitment Portal",
  portalSubtitle:
    "First Year (FY) Volunteer Recruitment — Behind the IEEE events, with the community, for the real impact.",
  bubbleTitle: "OPEX Recruitment Live!",
  bubbleSubtitle: "FY Volunteer Applications Open",
  showFloatingBubble: true,
  showNavbarLink: true,
  showPoster: true,
  showBrochureButton: true,
  requireEmailOtp: true,
  requireSlotBooking: true,
  blockOnGoogleTokenExpiry: false,
  closedPortalMessage: "There are no active recruitments at the moment.",
  closedFormMessage:
    "OPEX Recruitment applications are currently closed. Thank you for your interest!",
  closedBookingMessage: "Interview slot booking is currently closed.",
  whatsappTitle: "Join the IEEE OPEX Recruitment Group",
  whatsappDescription:
    "Get real-time announcements, schedule updates, and interact directly with the IEEE VIT Pune team.",
  section1Title: "Section 1: Personal Details",
  labelFullName: "Full Name",
  labelBranch: "Branch",
  labelContactNumber: "Contact Number",
  labelCollegeEmail: "College Email ID",
  branches: DEFAULT_BRANCHES,
  section2Title: "Section 2: Domain Preferences",
  labelDomainsQuestion: "Which domain(s) would you like to be a part of?",
  labelRankingQuestion: "Rank the following domains in order of preference.",
  domains: [
    "Social Media",
    "Graphics",
    "Technical",
    "Content",
    "Management",
    "Video Editing",
    "Aesthetic",
    "Curation",
    "Finance",
    "Sponsorship",
  ],
  maxDomainsSelectable: 3,
  enablePreferenceRanking: true,
  requireSecondPreference: false,
  requireThirdPreference: false,
  section3Title: "Section 3: General Questions",
  labelAboutAndWhyIeee:
    "Tell us about yourself and why you want to join IEEE Student Branch, VIT Pune.",
  labelSkillsForDomain:
    "What skills or qualities do you bring to your preferred domain?",
  labelIdeaOrInitiative:
    "If given the opportunity, what is one idea or initiative you would like to introduce to IEEE?",
  labelAdditionalThoughts:
    "Any questions, or additional thoughts you'd like to share with us?",
  requireAboutAndWhyIeee: true,
  requireSkillsForDomain: true,
  requireIdeaOrInitiative: true,
  requireAdditionalThoughts: false,
  customQuestions: [],
};

export const DEFAULT_SCHEDULE_WINDOW: ScheduleWindowConfig = {
  isLive: true,
  mode: "MANUAL",
  start: null,
  end: null,
};

export function computeWindowIsLive(windowConfig: ScheduleWindowConfig, now: Date = new Date()): boolean {
  if (windowConfig.mode === "AUTOMATIC") {
    const start = windowConfig.start ? new Date(windowConfig.start) : null;
    const end = windowConfig.end ? new Date(windowConfig.end) : null;
    return !!(start && end && !isNaN(start.getTime()) && !isNaN(end.getTime()) && now >= start && now <= end);
  }
  return Boolean(windowConfig.isLive);
}

export function mergeOpexSettings(
  raw: (Partial<OpexSettingsConfig> & { labelBranchAndDivision?: string }) | null | undefined
): OpexSettingsConfig {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_OPEX_SETTINGS };
  }
  const { labelBranchAndDivision: _legacyLabelBranch, ...rest } = raw;
  const filteredDomains = Array.isArray(raw.domains)
    ? raw.domains.filter((d): d is string => typeof d === "string" && d.trim().length > 0)
    : [];
  const filteredBranches = Array.isArray(raw.branches)
    ? raw.branches.filter((b): b is string => typeof b === "string" && b.trim().length > 0)
    : [];

  return {
    ...DEFAULT_OPEX_SETTINGS,
    ...rest,
    labelBranch:
      typeof raw.labelBranch === "string" && raw.labelBranch.trim().length > 0
        ? raw.labelBranch
        : DEFAULT_OPEX_SETTINGS.labelBranch,
    branches: filteredBranches.length > 0 ? filteredBranches : DEFAULT_OPEX_SETTINGS.branches,
    domains: filteredDomains.length > 0 ? filteredDomains : DEFAULT_OPEX_SETTINGS.domains,
    customQuestions: Array.isArray(raw.customQuestions)
      ? raw.customQuestions.filter(
          (q): q is CustomQuestionConfig =>
            Boolean(q && typeof q.id === "string" && typeof q.label === "string" && q.label.trim().length > 0)
        )
      : [],
  };
}
