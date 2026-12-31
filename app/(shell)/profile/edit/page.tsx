"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { undoImport, type Attachment, type Editable } from "@/lib/resume/review/choices";
import { draftLine, draftList, draftSummary, draftUrl } from "@/lib/profile/draftText";
import { EditProfileSkeleton } from "@/components/profile/EditProfileSkeleton";
import { ResumeUploader } from "@/components/profile/ResumeUploader";
import { SkillsInput } from "@/components/profile/SkillsInput";
import { EmploymentType } from "@prisma/client";
import { formatEmploymentType } from "@/lib/formatEmploymentType";

interface ProfileFormData {
  headline: string;
  location: string;
  openToRemote: boolean;
  openToRelocation: boolean;
  resumeUrl: string;
  resumeFileName: string;
  currentRole: string;
  yearsOfExperience: number | null;
  experienceSummary: string;
  skills: string[];
  primarySkills: string[];
  degree: string;
  school: string;
  graduationYear: number | null;
  desiredRoles: string[];
  desiredLocations: string[];
  employmentTypes: EmploymentType[];
  minSalary: number | null;
  maxSalary: number | null;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  personalWebsite: string;
}

const INITIAL_FORM_DATA: ProfileFormData = {
  headline: "",
  location: "",
  openToRemote: true,
  openToRelocation: false,
  resumeUrl: "",
  resumeFileName: "",
  currentRole: "",
  yearsOfExperience: null,
  experienceSummary: "",
  skills: [],
  primarySkills: [],
  degree: "",
  school: "",
  graduationYear: null,
  desiredRoles: [],
  desiredLocations: [],
  employmentTypes: [],
  minSalary: null,
  maxSalary: null,
  linkedinUrl: "",
  githubUrl: "",
  portfolioUrl: "",
  personalWebsite: "",
};

export default function EditProfilePage() {
  const router = useRouter();
  const [formData, setFormData] = useState<ProfileFormData>(INITIAL_FORM_DATA);
  const [staged, setStaged] = useState<{
    attachment: Attachment;
    previous: ProfileFormData;
    applied: Partial<Editable>;
  } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [revision, setRevision] = useState("");
  const [saveError, setSaveError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Fetch existing profile
  useEffect(() => {
    async function fetchProfile() {
      try {
        const response = await fetch("/api/profile");

        if (response.status === 404) {
          setRevision("new");
          setLoading(false);
          return;
        }

        if (response.status === 401) {
          router.replace("/login?next=/profile/edit");
          return;
        }
        if (!response.ok) {
          throw new Error("Failed to fetch profile");
        }

        const profile = await response.json();
        setRevision(profile.updatedAt);

        setFormData({
          headline: draftLine(profile.headline),
          location: draftLine(profile.location),
          openToRemote: profile.openToRemote ?? true,
          openToRelocation: profile.openToRelocation ?? false,
          resumeUrl: profile.resumeUrl || "",
          resumeFileName: profile.resumeFileName || "",
          currentRole: draftLine(profile.currentRole),
          yearsOfExperience: profile.yearsOfExperience,
          experienceSummary: draftSummary(profile.experienceSummary),
          skills: draftList(profile.skills),
          primarySkills: draftList(profile.primarySkills),
          degree: draftLine(profile.degree),
          school: draftLine(profile.school),
          graduationYear: profile.graduationYear,
          desiredRoles: draftList(profile.desiredRoles),
          desiredLocations: draftList(profile.desiredLocations),
          employmentTypes: profile.employmentTypes || [],
          minSalary: profile.minSalary,
          maxSalary: profile.maxSalary,
          linkedinUrl: draftUrl(profile.linkedinUrl),
          githubUrl: draftUrl(profile.githubUrl),
          portfolioUrl: draftUrl(profile.portfolioUrl),
          personalWebsite: draftUrl(profile.personalWebsite),
        });
      } catch (error) {
        console.error("Error fetching profile:", error);
        toast.error("Failed to load profile");
      } finally {
        setLoading(false);
      }
    }

    fetchProfile();
  }, [router]);

  function stage(attachment: Attachment, changes: Partial<Editable>) {
    setSaveError("");
    if (!attachment && staged) {
      setFormData((draft) => undoImport(draft, staged.previous, staged.applied));
      setStaged(null);
      return;
    }
    setStaged({ attachment, previous: formData, applied: changes });
    setFormData((draft) => ({ ...draft, ...changes }));
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || reviewing || !revision) return;
    setSaving(true);
    setSaveError("");
    try {
      const { resumeUrl: _url, resumeFileName: _file, ...fields } = formData;
      const attachment = staged?.attachment;
      const body = new FormData();
      if (attachment) {
        body.set("action", attachment.action);
        body.set("fields", JSON.stringify(fields));
        body.set("revision", revision);
        if (attachment.action === "replace") body.set("resume", attachment.file);
      }
      const response = await fetch(attachment ? "/api/profile/resume" : "/api/profile", {
        method: "POST",
        headers: attachment
          ? { "X-Waterloo-Profile": "save" }
          : { "Content-Type": "application/json", "X-Profile-Revision": revision },
        body: attachment ? body : JSON.stringify(fields),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) {
        setSaveError(
          response.status === 401
            ? "Your session expired. Sign in again before saving."
            : result?.error || "Could not save. Your edits are still here.",
        );
        return;
      }
      if (result.cleanupWarning)
        toast.warning("Profile saved. Your old resume file couldn't be deleted.");
      else toast.success("Profile saved.");
      router.push("/profile");
      router.refresh();
    } catch {
      setSaveError("Could not confirm the save. Check your connection and reload to verify.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <EditProfileSkeleton />;

  if (!revision)
    return (
      <div role="alert" className="mx-auto max-w-4xl p-8">
        Could not load your profile.{" "}
        <button type="button" className="underline" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 text-3xl font-bold text-foreground">Edit profile</h1>

      <section
        className="mb-8 rounded-lg border border-border bg-card p-4 sm:p-6"
        aria-label="Resume"
      >
        <h2 className="mb-4 text-lg font-semibold text-foreground">Resume</h2>
        <ResumeUploader
          current={formData}
          disabled={saving}
          pending={staged?.attachment ?? null}
          onReview={setReviewing}
          onStage={stage}
        />
      </section>
      <form onSubmit={handleSubmit} className="ph-no-capture ph-mask">
        <fieldset className="min-w-0 space-y-8 disabled:opacity-60" disabled={saving || reviewing}>
          {/* Basic Info */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Basic info</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="profile-headline" className="block text-sm font-medium text-foreground">Headline</label>
                <input
                  id="profile-headline"
                  type="text"
                  value={formData.headline}
                  onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-location" className="block text-sm font-medium text-foreground">Location</label>
                <input
                  id="profile-location"
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.openToRemote}
                    onChange={(e) => setFormData({ ...formData, openToRemote: e.target.checked })}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="text-sm text-foreground">Open to remote work</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.openToRelocation}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        openToRelocation: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="text-sm text-foreground">Open to relocation</span>
                </label>
              </div>
            </div>
          </section>

          {/* Experience */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Experience</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="profile-current-role" className="block text-sm font-medium text-foreground">Current role</label>
                <input
                  id="profile-current-role"
                  type="text"
                  value={formData.currentRole}
                  onChange={(e) => setFormData({ ...formData, currentRole: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-years-of-experience" className="block text-sm font-medium text-foreground">Years of experience</label>
                <input
                  id="profile-years-of-experience"
                  type="number"
                  value={formData.yearsOfExperience ?? ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      yearsOfExperience: e.target.value ? parseInt(e.target.value) : null,
                    })
                  }
                  min="0"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-experience-summary" className="block text-sm font-medium text-foreground">Summary</label>
                <textarea
                  id="profile-experience-summary"
                  value={formData.experienceSummary}
                  onChange={(e) => setFormData({ ...formData, experienceSummary: e.target.value })}
                  rows={4}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>
          </section>

          {/* Skills */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Skills</h2>
            <div className="space-y-4">
              <SkillsInput
                skills={formData.skills}
                onChange={(skills) => setFormData({ ...formData, skills })}
                label="All skills"
              />

              <SkillsInput
                skills={formData.primarySkills}
                onChange={(skills) => setFormData({ ...formData, primarySkills: skills })}
                label="Top skills"
                maxSkills={5}
              />
            </div>
          </section>

          {/* Education */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Education</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="profile-degree" className="block text-sm font-medium text-foreground">Degree</label>
                <input
                  id="profile-degree"
                  type="text"
                  value={formData.degree}
                  onChange={(e) => setFormData({ ...formData, degree: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-school" className="block text-sm font-medium text-foreground">School</label>
                <input
                  id="profile-school"
                  type="text"
                  value={formData.school}
                  onChange={(e) => setFormData({ ...formData, school: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-graduation-year" className="block text-sm font-medium text-foreground">Graduation year</label>
                <input
                  id="profile-graduation-year"
                  type="number"
                  value={formData.graduationYear || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      graduationYear: e.target.value ? parseInt(e.target.value) : null,
                    })
                  }
                  min="1950"
                  max={new Date().getFullYear() + 10}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>
          </section>

          {/* Job Preferences */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Job preferences</h2>
            <div className="space-y-4">
              <SkillsInput
                skills={formData.desiredRoles}
                onChange={(roles) => setFormData({ ...formData, desiredRoles: roles })}
                label="Roles"
              />

              <SkillsInput
                skills={formData.desiredLocations}
                onChange={(locations) => setFormData({ ...formData, desiredLocations: locations })}
                label="Locations"
              />

              <fieldset>
                <legend className="block text-sm font-medium text-foreground">Employment types</legend>
                <div className="mt-2 space-y-2">
                  {(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP"] as EmploymentType[]).map(
                    (type) => (
                      <label key={type} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={formData.employmentTypes.includes(type)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormData({
                                ...formData,
                                employmentTypes: [...formData.employmentTypes, type],
                              });
                            } else {
                              setFormData({
                                ...formData,
                                employmentTypes: formData.employmentTypes.filter((t) => t !== type),
                              });
                            }
                          }}
                          className="h-4 w-4 accent-primary"
                        />
                        <span className="text-sm text-foreground">{formatEmploymentType(type)}</span>
                      </label>
                    ),
                  )}
                </div>
              </fieldset>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profile-min-salary" className="block text-sm font-medium text-foreground">Minimum salary ($)</label>
                  <input
                    id="profile-min-salary"
                    type="number"
                    value={formData.minSalary || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        minSalary: e.target.value ? parseInt(e.target.value) : null,
                      })
                    }
                    min="0"
                    step="1000"
                    className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>

                <div>
                  <label htmlFor="profile-max-salary" className="block text-sm font-medium text-foreground">Maximum salary ($)</label>
                  <input
                    id="profile-max-salary"
                    type="number"
                    value={formData.maxSalary || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        maxSalary: e.target.value ? parseInt(e.target.value) : null,
                      })
                    }
                    min="0"
                    step="1000"
                    className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Links */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Links</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="profile-linkedin" className="block text-sm font-medium text-foreground">LinkedIn</label>
                <input
                  id="profile-linkedin"
                  type="url"
                  value={formData.linkedinUrl}
                  onChange={(e) => setFormData({ ...formData, linkedinUrl: e.target.value })}
                  placeholder="https://linkedin.com/in/yourprofile"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-github" className="block text-sm font-medium text-foreground">GitHub</label>
                <input
                  id="profile-github"
                  type="url"
                  value={formData.githubUrl}
                  onChange={(e) => setFormData({ ...formData, githubUrl: e.target.value })}
                  placeholder="https://github.com/yourusername"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-portfolio" className="block text-sm font-medium text-foreground">Portfolio</label>
                <input
                  id="profile-portfolio"
                  type="url"
                  value={formData.portfolioUrl}
                  onChange={(e) => setFormData({ ...formData, portfolioUrl: e.target.value })}
                  placeholder="https://yourportfolio.com"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-website" className="block text-sm font-medium text-foreground">Website</label>
                <input
                  id="profile-website"
                  type="url"
                  value={formData.personalWebsite}
                  onChange={(e) => setFormData({ ...formData, personalWebsite: e.target.value })}
                  placeholder="https://yourwebsite.com"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>
          </section>

          {saveError && (
            <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
              {saveError}
            </p>
          )}
          {reviewing && (
            <p className="text-sm text-muted-foreground">
              Finish or discard the resume review to save.
            </p>
          )}
          {/* Actions */}
          <div className="flex gap-4">
            <Link
              href="/profile"
              className="rounded-lg border border-input bg-card px-6 py-2 text-sm font-medium text-foreground hover:bg-muted"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving || reviewing}
              className="flex-1 rounded-lg border border-primary bg-primary px-6 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
