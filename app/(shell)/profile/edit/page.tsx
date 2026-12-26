"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { undoImport, type Attachment, type Editable } from "@/lib/resume/review/choices";
import { ResumeUploader } from "@/components/profile/ResumeUploader";
import { SkillsInput } from "@/components/profile/SkillsInput";
import { EmploymentType } from "@prisma/client";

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
          headline: profile.headline || "",
          location: profile.location || "",
          openToRemote: profile.openToRemote ?? true,
          openToRelocation: profile.openToRelocation ?? false,
          resumeUrl: profile.resumeUrl || "",
          resumeFileName: profile.resumeFileName || "",
          currentRole: profile.currentRole || "",
          yearsOfExperience: profile.yearsOfExperience,
          experienceSummary: profile.experienceSummary || "",
          skills: profile.skills || [],
          primarySkills: profile.primarySkills || [],
          degree: profile.degree || "",
          school: profile.school || "",
          graduationYear: profile.graduationYear,
          desiredRoles: profile.desiredRoles || [],
          desiredLocations: profile.desiredLocations || [],
          employmentTypes: profile.employmentTypes || [],
          minSalary: profile.minSalary,
          maxSalary: profile.maxSalary,
          linkedinUrl: profile.linkedinUrl || "",
          githubUrl: profile.githubUrl || "",
          portfolioUrl: profile.portfolioUrl || "",
          personalWebsite: profile.personalWebsite || "",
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
        toast.warning("Profile saved. The old attachment could not be removed from storage.");
      else toast.success("Profile saved.");
      router.push("/profile");
      router.refresh();
    } catch {
      setSaveError("Could not confirm the save. Check your connection and reload to verify.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="text-center">
          <p className="text-muted-foreground">Loading profile...</p>
        </div>
      </div>
    );
  }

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
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Edit Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Update your professional profile and job preferences
        </p>
      </div>

      <section
        className="mb-8 rounded-lg border border-border bg-card p-4 sm:p-6"
        aria-label="Resume"
      >
        <h2 className="mb-4 text-lg font-semibold text-foreground">
          Resume <span className="text-sm font-normal text-muted-foreground">Optional</span>
        </h2>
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
            <h2 className="mb-4 text-lg font-semibold text-foreground">Basic Info</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground">Headline</label>
                <input
                  type="text"
                  value={formData.headline}
                  onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
                  placeholder="e.g., Software Engineer | React & Node.js"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="e.g., Waterloo, ON"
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
                <label className="block text-sm font-medium text-foreground">Current Role</label>
                <input
                  type="text"
                  value={formData.currentRole}
                  onChange={(e) => setFormData({ ...formData, currentRole: e.target.value })}
                  placeholder="e.g., Senior Software Engineer"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Years of Experience</label>
                <input
                  type="number"
                  value={formData.yearsOfExperience || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      yearsOfExperience: e.target.value ? parseInt(e.target.value) : null,
                    })
                  }
                  placeholder="e.g., 5"
                  min="0"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Experience Summary</label>
                <textarea
                  value={formData.experienceSummary}
                  onChange={(e) => setFormData({ ...formData, experienceSummary: e.target.value })}
                  placeholder="Describe your work experience, key achievements, and responsibilities..."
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
                label="All Skills"
                placeholder="e.g., React, Node.js, Python"
              />

              <SkillsInput
                skills={formData.primarySkills}
                onChange={(skills) => setFormData({ ...formData, primarySkills: skills })}
                label="Primary Skills (Top 3-5)"
                placeholder="Your core competencies"
                maxSkills={5}
              />
            </div>
          </section>

          {/* Education */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Education</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground">Degree</label>
                <input
                  type="text"
                  value={formData.degree}
                  onChange={(e) => setFormData({ ...formData, degree: e.target.value })}
                  placeholder="e.g., Bachelor of Computer Science"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">School</label>
                <input
                  type="text"
                  value={formData.school}
                  onChange={(e) => setFormData({ ...formData, school: e.target.value })}
                  placeholder="e.g., University of Waterloo"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Graduation Year</label>
                <input
                  type="number"
                  value={formData.graduationYear || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      graduationYear: e.target.value ? parseInt(e.target.value) : null,
                    })
                  }
                  placeholder="e.g., 2020"
                  min="1950"
                  max={new Date().getFullYear() + 10}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>
          </section>

          {/* Job Preferences */}
          <section className="rounded-lg border border-border bg-card p-6">
            <h2 className="mb-4 text-lg font-semibold text-foreground">Job Preferences</h2>
            <div className="space-y-4">
              <SkillsInput
                skills={formData.desiredRoles}
                onChange={(roles) => setFormData({ ...formData, desiredRoles: roles })}
                label="Desired Roles"
                placeholder="e.g., Software Engineer, Full Stack Developer"
              />

              <SkillsInput
                skills={formData.desiredLocations}
                onChange={(locations) => setFormData({ ...formData, desiredLocations: locations })}
                label="Preferred Locations"
                placeholder="e.g., Waterloo, Toronto, Remote"
              />

              <div>
                <label className="block text-sm font-medium text-foreground">Employment Types</label>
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
                        <span className="text-sm text-foreground">{type.replace("_", " ")}</span>
                      </label>
                    ),
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground">Min Salary ($)</label>
                  <input
                    type="number"
                    value={formData.minSalary || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        minSalary: e.target.value ? parseInt(e.target.value) : null,
                      })
                    }
                    placeholder="e.g., 100000"
                    min="0"
                    step="1000"
                    className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground">Max Salary ($)</label>
                  <input
                    type="number"
                    value={formData.maxSalary || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        maxSalary: e.target.value ? parseInt(e.target.value) : null,
                      })
                    }
                    placeholder="e.g., 150000"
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
                <label className="block text-sm font-medium text-foreground">LinkedIn</label>
                <input
                  type="url"
                  value={formData.linkedinUrl}
                  onChange={(e) => setFormData({ ...formData, linkedinUrl: e.target.value })}
                  placeholder="https://linkedin.com/in/yourprofile"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">GitHub</label>
                <input
                  type="url"
                  value={formData.githubUrl}
                  onChange={(e) => setFormData({ ...formData, githubUrl: e.target.value })}
                  placeholder="https://github.com/yourusername"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Portfolio</label>
                <input
                  type="url"
                  value={formData.portfolioUrl}
                  onChange={(e) => setFormData({ ...formData, portfolioUrl: e.target.value })}
                  placeholder="https://yourportfolio.com"
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Personal Website</label>
                <input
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
              Finish or discard the resume review above to save this profile.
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
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}
