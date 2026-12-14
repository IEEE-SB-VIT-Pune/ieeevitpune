"use client";

import React, { useState } from "react";
import {
  Plus,
  Trash2,
  Sliders,
  Layers,
  MessageSquare,
  Sparkles,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_OPEX_SETTINGS,
  type OpexSettingsConfig,
} from "@/lib/recruitment-config";

interface OpexCustomizationPanelProps {
  settings: OpexSettingsConfig;
  onChange: (next: OpexSettingsConfig) => void;
  disabled?: boolean;
}

export function OpexCustomizationPanel({
  settings,
  onChange,
  disabled = false,
}: OpexCustomizationPanelProps) {
  const [newDomain, setNewDomain] = useState("");
  const [newQLabel, setNewQLabel] = useState("");
  const [newQPlaceholder, setNewQPlaceholder] = useState("");
  const [newQRequired, setNewQRequired] = useState(false);

  const update = <K extends keyof OpexSettingsConfig>(
    key: K,
    val: OpexSettingsConfig[K]
  ) => {
    onChange({ ...settings, [key]: val });
  };

  const handleAddDomain = () => {
    const trimmed = newDomain.trim();
    if (!trimmed) return;
    if (settings.domains.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
      setNewDomain("");
      return;
    }
    update("domains", [...settings.domains, trimmed]);
    setNewDomain("");
  };

  const handleRemoveDomain = (domain: string) => {
    if (settings.domains.length <= 1) return;
    update(
      "domains",
      settings.domains.filter((d) => d !== domain)
    );
  };

  const handleMoveDomain = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= settings.domains.length) return;
    const copy = [...settings.domains];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    update("domains", copy);
  };

  const handleAddCustomQuestion = () => {
    const label = newQLabel.trim();
    if (!label) return;
    const id = `q_${Date.now()}`;
    update("customQuestions", [
      ...settings.customQuestions,
      {
        id,
        label,
        placeholder: newQPlaceholder.trim(),
        required: newQRequired,
      },
    ]);
    setNewQLabel("");
    setNewQPlaceholder("");
    setNewQRequired(false);
  };

  const handleRemoveCustomQuestion = (id: string) => {
    update(
      "customQuestions",
      settings.customQuestions.filter((q) => q.id !== id)
    );
  };

  const ToggleRow = ({
    label,
    description,
    value,
    onToggle,
  }: {
    label: string;
    description?: string;
    value: boolean;
    onToggle: (v: boolean) => void;
  }) => (
    <div className="flex items-center justify-between gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-lg border border-border/30 bg-background/40 min-w-0">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-foreground break-words">{label}</p>
        {description && (
          <p className="text-[10px] text-muted-foreground leading-snug mt-0.5 break-words">{description}</p>
        )}
      </div>
      <div className="flex gap-1 shrink-0">
        <Button
          type="button"
          size="sm"
          variant={value ? "default" : "outline"}
          disabled={disabled}
          onClick={() => onToggle(true)}
          className="h-8 px-2.5 text-[10px] font-bold"
        >
          ON
        </Button>
        <Button
          type="button"
          size="sm"
          variant={!value ? "destructive" : "outline"}
          disabled={disabled}
          onClick={() => onToggle(false)}
          className="h-8 px-2.5 text-[10px] font-bold"
        >
          OFF
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 sm:space-y-6 min-w-0">
      {/* 1. Master Portal & Visibility Toggles */}
      <div className="border border-border/40 rounded-xl p-3 sm:p-4 bg-muted/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/20 pb-3">
          <h3 className="font-bold text-xs sm:text-sm text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Sliders className="h-4 w-4 text-primary shrink-0" /> OPEX Portal & Workflow Controls
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => {
              if (confirm("Reset all OPEX customization settings to defaults?")) {
                onChange({ ...DEFAULT_OPEX_SETTINGS });
              }
            }}
            className="h-7 text-[10px] gap-1 shrink-0"
          >
            <RotateCcw className="h-3 w-3" /> Reset Defaults
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <ToggleRow
            label="Recruitment Portal Master Switch"
            description="Turn the entire /recruitment portal ON or OFF"
            value={settings.recruitmentPortalEnabled}
            onToggle={(v) => update("recruitmentPortalEnabled", v)}
          />
          <ToggleRow
            label="Floating Home Bubble"
            description="Show the live recruitment popup on the homepage"
            value={settings.showFloatingBubble}
            onToggle={(v) => update("showFloatingBubble", v)}
          />
          <ToggleRow
            label="Navbar Recruitment Link"
            description="Show Recruitment link with live dot in top navbar"
            value={settings.showNavbarLink}
            onToggle={(v) => update("showNavbarLink", v)}
          />
          <ToggleRow
            label="Show OPEX Poster Banner"
            description="Display the OPEX Recruitment poster on /recruitment"
            value={settings.showPoster}
            onToggle={(v) => update("showPoster", v)}
          />
          <ToggleRow
            label="Show Domains Brochure Button"
            description="Allow candidates to view/download the PDF brochure"
            value={settings.showBrochureButton}
            onToggle={(v) => update("showBrochureButton", v)}
          />
          <ToggleRow
            label="Require Email OTP Verification"
            description="Verify college email with 6-digit OTP before form"
            value={settings.requireEmailOtp}
            onToggle={(v) => update("requireEmailOtp", v)}
          />
          <ToggleRow
            label="Require Interview Slot Booking"
            description="Enable Step 4 (Slot Booking) after WhatsApp join"
            value={settings.requireSlotBooking}
            onToggle={(v) => update("requireSlotBooking", v)}
          />
          <ToggleRow
            label="Block on Google Token Expiry"
            description="If OFF, MongoDB submissions continue even if Sheets token expires"
            value={settings.blockOnGoogleTokenExpiry}
            onToggle={(v) => update("blockOnGoogleTokenExpiry", v)}
          />
        </div>
      </div>

      {/* 2. Branding & Messages */}
      <div className="border border-border/40 rounded-xl p-3 sm:p-4 bg-muted/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/20 pb-3">
          <h3 className="font-bold text-xs sm:text-sm text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-primary shrink-0" /> Branding, Bubble & Status Messages
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Portal Heading</Label>
            <Input
              value={settings.portalTitle}
              onChange={(e) => update("portalTitle", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Campaign Tag (DB Label)</Label>
            <Input
              value={settings.campaignTag}
              onChange={(e) => update("campaignTag", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Portal Subtitle</Label>
          <Input
            value={settings.portalSubtitle}
            onChange={(e) => update("portalSubtitle", e.target.value)}
            disabled={disabled}
            className="h-9 text-xs"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Floating Bubble Title</Label>
            <Input
              value={settings.bubbleTitle}
              onChange={(e) => update("bubbleTitle", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Floating Bubble Subtitle</Label>
            <Input
              value={settings.bubbleSubtitle}
              onChange={(e) => update("bubbleSubtitle", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">WhatsApp Card Heading</Label>
            <Input
              value={settings.whatsappTitle}
              onChange={(e) => update("whatsappTitle", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">WhatsApp Card Description</Label>
            <Input
              value={settings.whatsappDescription}
              onChange={(e) => update("whatsappDescription", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label className="text-[11px]">Portal Closed Message</Label>
            <Input
              value={settings.closedPortalMessage}
              onChange={(e) => update("closedPortalMessage", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Form Closed Message</Label>
            <Input
              value={settings.closedFormMessage}
              onChange={(e) => update("closedFormMessage", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Booking Closed Message</Label>
            <Input
              value={settings.closedBookingMessage}
              onChange={(e) => update("closedBookingMessage", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
        </div>
      </div>

      {/* 3. Domain Options & Preference Ranking */}
      <div className="border border-border/40 rounded-xl p-3 sm:p-4 bg-muted/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/20 pb-3">
          <h3 className="font-bold text-xs sm:text-sm text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="h-4 w-4 text-primary shrink-0" /> Domains & Preference Ranking
          </h3>
          <span className="text-[10px] font-bold text-muted-foreground">
            {settings.domains.length} domain(s)
          </span>
        </div>

        <div className="flex gap-2 min-w-0">
          <Input
            placeholder="Add a domain (e.g. Social Media, Graphics...)"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddDomain();
              }
            }}
            disabled={disabled}
            className="h-9 text-xs min-w-0 flex-1"
          />
          <Button
            type="button"
            size="sm"
            onClick={handleAddDomain}
            disabled={disabled || !newDomain.trim()}
            className="h-9 px-3 text-xs gap-1 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {settings.domains.map((domain, idx) => (
            <div
              key={domain}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/25 text-xs font-semibold text-foreground max-w-full"
            >
              <span className="break-words">{domain}</span>
              <button
                type="button"
                disabled={disabled || idx === 0}
                onClick={() => handleMoveDomain(idx, -1)}
                className="text-muted-foreground hover:text-foreground disabled:opacity-30 p-0.5 shrink-0"
                title="Move left"
                aria-label={`Move ${domain} left`}
              >
                <ArrowLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={disabled || idx === settings.domains.length - 1}
                onClick={() => handleMoveDomain(idx, 1)}
                className="text-muted-foreground hover:text-foreground disabled:opacity-30 p-0.5 shrink-0"
                title="Move right"
                aria-label={`Move ${domain} right`}
              >
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={disabled || settings.domains.length <= 1}
                onClick={() => handleRemoveDomain(domain)}
                className="text-destructive hover:opacity-80 disabled:opacity-30 p-0.5 ml-0.5 shrink-0"
                title="Remove domain"
                aria-label={`Remove ${domain}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div className="space-y-1">
            <Label className="text-xs">Max Domains Selectable</Label>
            <Input
              type="number"
              min={1}
              max={15}
              value={settings.maxDomainsSelectable}
              onChange={(e) =>
                update("maxDomainsSelectable", Math.max(1, Math.min(15, Number(e.target.value) || 1)))
              }
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <ToggleRow
            label="Enable Preference Ranking"
            description="Show 1st / 2nd / 3rd Preference dropdowns"
            value={settings.enablePreferenceRanking}
            onToggle={(v) => update("enablePreferenceRanking", v)}
          />
          {settings.enablePreferenceRanking && (
            <>
              <ToggleRow
                label="Require Second Preference"
                value={settings.requireSecondPreference}
                onToggle={(v) => update("requireSecondPreference", v)}
              />
              <ToggleRow
                label="Require Third Preference"
                value={settings.requireThirdPreference}
                onToggle={(v) => update("requireThirdPreference", v)}
              />
            </>
          )}
        </div>
      </div>

      {/* 4. Form Section Titles & Question Labels */}
      <div className="border border-border/40 rounded-xl p-3 sm:p-4 bg-muted/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/20 pb-3">
          <h3 className="font-bold text-xs sm:text-sm text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <MessageSquare className="h-4 w-4 text-primary shrink-0" /> Form Sections & Question Customization
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <Label className="text-[11px]">Section 1 Title</Label>
            <Input
              value={settings.section1Title}
              onChange={(e) => update("section1Title", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Section 2 Title</Label>
            <Input
              value={settings.section2Title}
              onChange={(e) => update("section2Title", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Section 3 Title</Label>
            <Input
              value={settings.section3Title}
              onChange={(e) => update("section3Title", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-[11px]">Section 1 — Field 1 Label</Label>
            <Input
              value={settings.labelFullName}
              onChange={(e) => update("labelFullName", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Section 1 — Branch Field Label</Label>
            <Input
              value={settings.labelBranch}
              onChange={(e) => update("labelBranch", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Section 1 — Field 3 Label</Label>
            <Input
              value={settings.labelContactNumber}
              onChange={(e) => update("labelContactNumber", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Section 1 — Field 4 Label</Label>
            <Input
              value={settings.labelCollegeEmail}
              onChange={(e) => update("labelCollegeEmail", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Section 2 — Domains Question</Label>
            <Input
              value={settings.labelDomainsQuestion}
              onChange={(e) => update("labelDomainsQuestion", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Section 2 — Ranking Question</Label>
            <Input
              value={settings.labelRankingQuestion}
              onChange={(e) => update("labelRankingQuestion", e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
          </div>
        </div>

        {/* Section 3 Questions + Required toggles */}
        <div className="space-y-2.5 pt-2 border-t border-border/20">
          <p className="text-[11px] font-bold uppercase text-muted-foreground">
            Section 3 General Questions
          </p>
          {[
            {
              labelKey: "labelAboutAndWhyIeee" as const,
              reqKey: "requireAboutAndWhyIeee" as const,
              num: 1,
            },
            {
              labelKey: "labelSkillsForDomain" as const,
              reqKey: "requireSkillsForDomain" as const,
              num: 2,
            },
            {
              labelKey: "labelIdeaOrInitiative" as const,
              reqKey: "requireIdeaOrInitiative" as const,
              num: 3,
            },
            {
              labelKey: "labelAdditionalThoughts" as const,
              reqKey: "requireAdditionalThoughts" as const,
              num: 4,
            },
          ].map(({ labelKey, reqKey, num }) => (
            <div key={labelKey} className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
              <Input
                value={settings[labelKey]}
                onChange={(e) => update(labelKey, e.target.value)}
                disabled={disabled}
                className="h-9 text-xs flex-1"
                aria-label={`General Question ${num}`}
              />
              <Button
                type="button"
                size="sm"
                variant={settings[reqKey] ? "default" : "outline"}
                disabled={disabled}
                onClick={() => update(reqKey, !settings[reqKey])}
                className="h-9 px-3 text-[10px] font-bold shrink-0"
              >
                {settings[reqKey] ? "Required" : "Optional"}
              </Button>
            </div>
          ))}
        </div>

        {/* Extra Custom Questions */}
        <div className="space-y-3 pt-3 border-t border-border/20">
          <p className="text-[11px] font-bold uppercase text-muted-foreground">
            Extra Custom Questions ({settings.customQuestions.length})
          </p>

          {settings.customQuestions.length > 0 && (
            <div className="space-y-2">
              {settings.customQuestions.map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border/40 bg-background/50 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground break-words">{q.label}</p>
                    <p className="text-[10px] text-muted-foreground break-words">
                      {q.required ? "Required" : "Optional"}
                      {q.placeholder ? ` · Placeholder: ${q.placeholder}` : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled}
                    onClick={() => handleRemoveCustomQuestion(q.id)}
                    className="h-8 w-8 text-destructive hover:bg-destructive/10 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              placeholder="New question text..."
              value={newQLabel}
              onChange={(e) => setNewQLabel(e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
            <Input
              placeholder="Placeholder (optional)"
              value={newQPlaceholder}
              onChange={(e) => setNewQPlaceholder(e.target.value)}
              disabled={disabled}
              className="h-9 text-xs"
            />
            <div className="sm:col-span-2 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={newQRequired ? "default" : "outline"}
                disabled={disabled}
                onClick={() => setNewQRequired((v) => !v)}
                className="h-9 px-3 text-[10px] font-bold flex-1 sm:flex-none"
              >
                {newQRequired ? "Required" : "Optional"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={disabled || !newQLabel.trim()}
                onClick={handleAddCustomQuestion}
                className="h-9 px-3 text-xs gap-1 flex-1 sm:flex-none"
              >
                <Plus className="h-3.5 w-3.5" /> Add Question
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
