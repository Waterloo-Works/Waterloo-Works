import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import { prisma } from "@/utils/prisma";
import { getResumePath, resumeDownloadUrl } from "@/lib/profile/resume-upload-server";
import { formatEmploymentType } from "@/lib/formatEmploymentType";
import { torontoDate } from "@/lib/torontoDate";

export const metadata = { title: "Profile | Waterloo.app" };

function formatSalary(min: number | null, max: number | null) {
	const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
	if (min != null && max != null) return `${dollars(min)}–${dollars(max)}`;
	if (min != null) return `From ${dollars(min)}`;
	return `Up to ${dollars(max ?? 0)}`;
}

export default async function ProfilePage() {
	const supabase = await createClient();
	const {
		data: { user },
	} = await supabase.auth.getUser();

	if (!user) {
		redirect("/login");
	}

	// Fetch or create user profile
	let profile = await prisma.userProfile.findUnique({
		where: { userId: user.id },
	});

	// If no profile exists, create one and redirect to edit
	if (!profile) {
		profile = await prisma.userProfile.create({
			data: { userId: user.id },
		});
		redirect("/profile/edit");
	}

	return (
		<div className="ph-no-capture ph-mask mx-auto max-w-4xl px-6 py-8" data-private>
			{/* Header */}
			<div className="mb-8 flex items-start justify-between gap-4">
				<h1 className="text-3xl font-bold text-foreground">Profile</h1>
				<Link
					href="/profile/edit"
					className="shrink-0 whitespace-nowrap rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
				>
					Edit
				</Link>
			</div>

			<Link className="mb-8 block rounded-xl border bg-card p-4 font-medium hover:underline" href="/directory">
        Your directory card →
      </Link>
      {/* Profile Completeness */}
			<div className="mb-8 rounded-lg border border-border bg-card p-6">
				<p className="mb-2 text-sm font-medium text-foreground">
					{profile.completionScore}% complete
				</p>
				<div className="h-2 overflow-hidden rounded-full bg-muted">
					<div
						className="h-full bg-primary transition-all"
						style={{ width: `${profile.completionScore}%` }}
					/>
				</div>
			</div>

			{/* Resume */}
			{getResumePath(profile.resumeUrl, user.id) && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">Resume</h2>
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background p-4">
						<div className="flex min-w-0 items-center gap-3">
							<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-border">
								<svg
									className="h-5 w-5 text-muted-foreground"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
									/>
								</svg>
							</div>
							<div>
								<p className="break-all text-sm font-medium text-foreground">
									{profile.resumeFileName}
								</p>
								<p className="text-xs text-muted-foreground">
									Uploaded {torontoDate.format(new Date(profile.resumeUploadedAt!))}
								</p>
							</div>
						</div>
						<a
							href={resumeDownloadUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="rounded-lg border border-input px-4 py-2 text-sm font-medium text-foreground hover:bg-card"
						>
							Download
						</a>
					</div>
				</section>
			)}

			{/* Basic Info */}
			{(profile.headline || profile.location || profile.openToRemote || profile.openToRelocation) && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">Basic info</h2>
					<dl className="space-y-3">
						{profile.headline && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">Headline</dt>
								<dd className="mt-1 text-sm text-foreground">{profile.headline}</dd>
							</div>
						)}
						{profile.location && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">Location</dt>
								<dd className="mt-1 text-sm text-foreground">{profile.location}</dd>
							</div>
						)}
						{(profile.openToRemote || profile.openToRelocation) && (
							<div>
								<dt className="sr-only">Work preferences</dt>
								<dd className="flex flex-wrap gap-2">
									{profile.openToRemote && (
										<span className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground">
											Open to remote work
										</span>
									)}
									{profile.openToRelocation && (
										<span className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground">
											Open to relocation
										</span>
									)}
								</dd>
							</div>
						)}
					</dl>
				</section>
			)}

			{/* Experience */}
			{(profile.currentRole || profile.yearsOfExperience !== null || profile.experienceSummary) && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">Experience</h2>
					<dl className="space-y-3">
						{profile.currentRole && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">Current role</dt>
								<dd className="mt-1 text-sm text-foreground">{profile.currentRole}</dd>
							</div>
						)}
						{profile.yearsOfExperience !== null && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">
									Years of experience
								</dt>
								<dd className="mt-1 text-sm text-foreground">{profile.yearsOfExperience}</dd>
							</div>
						)}
						{profile.experienceSummary && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">Summary</dt>
								<dd className="mt-1 text-sm text-foreground whitespace-pre-wrap">
									{profile.experienceSummary}
								</dd>
							</div>
						)}
					</dl>
				</section>
			)}

			{/* Skills */}
			{profile.skills.length > 0 && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">Skills</h2>
					<div className="flex flex-wrap gap-2">
						{profile.skills.map((skill) => (
							<span
								key={skill}
								className="inline-flex items-center rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
							>
								{skill}
							</span>
						))}
					</div>
				</section>
			)}

			{profile.primarySkills.length > 0 && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">Top skills</h2>
					<div className="flex flex-wrap gap-2">
						{profile.primarySkills.map((skill) => (
							<span
								key={skill}
								className="inline-flex items-center rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
							>
								{skill}
							</span>
						))}
					</div>
				</section>
			)}

			{/* Education */}
			{(profile.degree || profile.school || profile.graduationYear != null) && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">Education</h2>
					<dl className="space-y-3">
						{profile.degree && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">Degree</dt>
								<dd className="mt-1 text-sm text-foreground">{profile.degree}</dd>
							</div>
						)}
						{profile.school && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">School</dt>
								<dd className="mt-1 text-sm text-foreground">{profile.school}</dd>
							</div>
						)}
						{profile.graduationYear != null && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">
									Graduation year
								</dt>
								<dd className="mt-1 text-sm text-foreground">
									{profile.graduationYear}
								</dd>
							</div>
						)}
					</dl>
				</section>
			)}

			{/* Job Preferences */}
			{(profile.desiredRoles.length > 0 ||
				profile.desiredLocations.length > 0 ||
				profile.employmentTypes.length > 0 ||
				profile.minSalary != null ||
				profile.maxSalary != null) && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">
						Job preferences
					</h2>
					<dl className="space-y-4">
						{profile.desiredRoles.length > 0 && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">
									Roles
								</dt>
								<dd className="mt-1 flex flex-wrap gap-2">
									{profile.desiredRoles.map((role) => (
										<span
											key={role}
											className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground"
										>
											{role}
										</span>
									))}
								</dd>
							</div>
						)}
						{profile.desiredLocations.length > 0 && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">
									Locations
								</dt>
								<dd className="mt-1 flex flex-wrap gap-2">
									{profile.desiredLocations.map((location) => (
										<span
											key={location}
											className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground"
										>
											{location}
										</span>
									))}
								</dd>
							</div>
						)}
						{profile.employmentTypes.length > 0 && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">
									Employment types
								</dt>
								<dd className="mt-1 flex flex-wrap gap-2">
									{profile.employmentTypes.map((type) => (
										<span
											key={type}
											className="inline-flex items-center rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-foreground"
										>
											{formatEmploymentType(type)}
										</span>
									))}
								</dd>
							</div>
						)}
						{(profile.minSalary != null || profile.maxSalary != null) && (
							<div>
								<dt className="text-sm font-medium text-muted-foreground">Salary</dt>
								<dd className="mt-1 text-sm text-foreground">
									{formatSalary(profile.minSalary, profile.maxSalary)}
								</dd>
							</div>
						)}
					</dl>
				</section>
			)}

			{/* Links */}
			{(profile.linkedinUrl ||
				profile.githubUrl ||
				profile.portfolioUrl ||
				profile.personalWebsite) && (
				<section className="mb-8 rounded-lg border border-border bg-card p-6">
					<h2 className="mb-4 text-lg font-semibold text-foreground">Links</h2>
					<div className="space-y-2">
						{profile.linkedinUrl && (
							<a
								href={profile.linkedinUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
							>
								<svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
									<path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
								</svg>
								LinkedIn
							</a>
						)}
						{profile.githubUrl && (
							<a
								href={profile.githubUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
							>
								<svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
									<path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.840 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
								</svg>
								GitHub
							</a>
						)}
						{profile.portfolioUrl && (
							<a
								href={profile.portfolioUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
							>
								<svg
									className="h-4 w-4"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
									/>
								</svg>
								Portfolio
							</a>
						)}
						{profile.personalWebsite && (
							<a
								href={profile.personalWebsite}
								target="_blank"
								rel="noopener noreferrer"
								className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
							>
								<svg
									className="h-4 w-4"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
									/>
								</svg>
								Website
							</a>
						)}
					</div>
				</section>
			)}
		</div>
	);
}
