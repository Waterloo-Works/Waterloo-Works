"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { undoImport, type Attachment, type Editable } from "@/lib/resume/review/choices";
import { lineLimit, summaryLimit, urlLimit } from "@/lib/profile/draftText";
import { keepEdits, profileDraft, profileSubmission, type ProfileDraft } from "@/lib/profile/editor";
import { saveAgain } from "@/lib/profile/profileFields";
import { EditProfileSkeleton } from "@/components/profile/EditProfileSkeleton";
import { ResumeUploader } from "@/components/profile/ResumeUploader";
import { SkillsInput } from "@/components/profile/SkillsInput";
import { EmploymentType } from "@prisma/client";
import { formatEmploymentType } from "@/lib/formatEmploymentType";

type ProfileFormData = ProfileDraft;
const emptyDraft = profileDraft();

function marked(fieldError: string, name: string) {
  return fieldError === name ? { "aria-invalid": true as const, "aria-describedby": "profile-save-error" } : {};
}

export default function EditProfilePage() {
  const router = useRouter();
  const [formData, setFormData] = useState<ProfileFormData>(emptyDraft);
  const [base, setBase] = useState<ProfileFormData>(emptyDraft);
  const [staged, setStaged] = useState<{
    attachment: Attachment;
    previous: ProfileFormData;
    applied: Partial<Editable>;
  } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [revision, setRevision] = useState("");
  const [saveError, setSaveError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => {
    if (!fieldError) return;
    document.querySelector<HTMLElement>(`[name="${fieldError}"]`)?.focus();
  }, [fieldError, focusTick]);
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
        const draft = profileDraft(profile);
        setRevision(profile.updatedAt);
        setBase(draft);
        setFormData(draft);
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

  async function adoptLatest(pending: FormData) {
    const response = await fetch("/api/profile");
    if (!response.ok) return;
    const profile = await response.json();
    const latest = profileDraft(profile);
    setFormData(keepEdits(base, formData, latest, pending));
    setBase(latest);
    if (profile.updatedAt) setRevision(profile.updatedAt);
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || reviewing || !revision) return;
    const form = e.currentTarget;
    const pending = new FormData(form);
    const fields = profileSubmission(formData, pending);
    setSaving(true);
    setSaveError("");
    setFieldError("");
    try {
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
      if (response.status === 401) {
        setSaveError("Your session expired. Sign in again before saving.");
        return;
      }
      if (result?.field) {
        setFieldError(result.field);
        setFocusTick((tick) => tick + 1);
        setSaveError(result.error);
        return;
      }
      if (response.status === 409 || !result) {
        await adoptLatest(pending);
        setSaveError(saveAgain);
        return;
      }
      if (!response.ok) {
        if (response.status >= 500) await adoptLatest(pending);
        setSaveError(result.error || saveAgain);
        return;
      }
      if (result.cleanupWarning)
        toast.warning("Profile saved. Your old resume file couldn't be deleted.");
      else toast.success("Profile saved.");
      router.push("/profile");
      router.refresh();
    } catch {
      setSaveError(saveAgain);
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
    <div className="ph-no-capture ph-mask mx-auto max-w-4xl px-4 py-8 sm:px-6" data-private>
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
      <form onSubmit={handleSubmit} className="ph-no-capture ph-mask [&_[aria-invalid=true]]:border-red-800">
        <fieldset className="min-w-0 space-y-8 disabled:opacity-60" disabled={saving || reviewing}>
          {/* Basic Info */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Basic info</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="profile-headline" className="block text-sm font-medium text-foreground">Headline</label>
                <input
                  id="profile-headline"
                  name="headline"
                  type="text"
                  maxLength={lineLimit}
                  {...marked(fieldError, "headline")}
                  value={formData.headline}
                  onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-location" className="block text-sm font-medium text-foreground">Location</label>
                <input
                  id="profile-location"
                  name="location"
                  type="text"
                  maxLength={lineLimit}
                  {...marked(fieldError, "location")}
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
                  name="currentRole"
                  type="text"
                  maxLength={lineLimit}
                  {...marked(fieldError, "currentRole")}
                  value={formData.currentRole}
                  onChange={(e) => setFormData({ ...formData, currentRole: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-years-of-experience" className="block text-sm font-medium text-foreground">Years of experience</label>
                <input
                  id="profile-years-of-experience"
                  name="yearsOfExperience"
                  type="number"
                  {...marked(fieldError, "yearsOfExperience")}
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
                  name="experienceSummary"
                  maxLength={summaryLimit}
                  {...marked(fieldError, "experienceSummary")}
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
                name="skills"
                maxLength={lineLimit}
                invalid={fieldError === "skills"}
                describedBy="profile-save-error"
              />

              <SkillsInput
                skills={formData.primarySkills}
                onChange={(skills) => setFormData({ ...formData, primarySkills: skills })}
                label="Top skills"
                maxSkills={5}
                name="primarySkills"
                maxLength={lineLimit}
                invalid={fieldError === "primarySkills"}
                describedBy="profile-save-error"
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
                  name="degree"
                  type="text"
                  maxLength={lineLimit}
                  {...marked(fieldError, "degree")}
                  value={formData.degree}
                  onChange={(e) => setFormData({ ...formData, degree: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-school" className="block text-sm font-medium text-foreground">School</label>
                <input
                  id="profile-school"
                  name="school"
                  type="text"
                  maxLength={lineLimit}
                  {...marked(fieldError, "school")}
                  value={formData.school}
                  onChange={(e) => setFormData({ ...formData, school: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label htmlFor="profile-graduation-year" className="block text-sm font-medium text-foreground">Graduation year</label>
                <input
                  id="profile-graduation-year"
                  name="graduationYear"
                  type="number"
                  {...marked(fieldError, "graduationYear")}
                  value={formData.graduationYear ?? ""}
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
                name="desiredRoles"
                maxLength={lineLimit}
                invalid={fieldError === "desiredRoles"}
                describedBy="profile-save-error"
              />

              <SkillsInput
                skills={formData.desiredLocations}
                onChange={(locations) => setFormData({ ...formData, desiredLocations: locations })}
                label="Locations"
                name="desiredLocations"
                maxLength={lineLimit}
                invalid={fieldError === "desiredLocations"}
                describedBy="profile-save-error"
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
                    name="minSalary"
                    type="number"
                    {...marked(fieldError, "minSalary")}
                    value={formData.minSalary ?? ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        minSalary: e.target.value ? parseInt(e.target.value) : null,
                      })
                    }
                    min="0"
                    step="1"
                    className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>

                <div>
                  <label htmlFor="profile-max-salary" className="block text-sm font-medium text-foreground">Maximum salary ($)</label>
                  <input
                    id="profile-max-salary"
                    name="maxSalary"
                    type="number"
                    {...marked(fieldError, "maxSalary")}
                    value={formData.maxSalary ?? ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        maxSalary: e.target.value ? parseInt(e.target.value) : null,
                      })
                    }
                    min="0"
                    step="1"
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
                  name="linkedinUrl"
                  type="url"
                  maxLength={urlLimit}
                  {...marked(fieldError, "linkedinUrl")}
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
                  name="githubUrl"
                  type="url"
                  maxLength={urlLimit}
                  {...marked(fieldError, "githubUrl")}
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
                  name="portfolioUrl"
                  type="url"
                  maxLength={urlLimit}
                  {...marked(fieldError, "portfolioUrl")}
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
                  name="personalWebsite"
                  type="url"
                  maxLength={urlLimit}
                  {...marked(fieldError, "personalWebsite")}
                  value={formData.personalWebsite}
                  onChange={(e) => setFormData({ ...formData, personalWebsite: e.target.value })}
                  placeholder="https://yourwebsite.com"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>
          </section>

          {saveError && (
            <p id="profile-save-error" role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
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
