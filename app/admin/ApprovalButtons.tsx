"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { approveJob, rejectJob } from "@/app/actions/jobs";
import { actionError, outOfDateText } from "@/lib/actionError";

export default function ApprovalButtons({ jobId, revision }: { jobId: string; revision: string }) {
	const [loading, setLoading] = useState<"approve" | "reject" | null>(null);
	const [showRejectModal, setShowRejectModal] = useState(false);
	const [rejectionReason, setRejectionReason] = useState("");
	const [error, setError] = useState<string | null>(null);
	const router = useRouter();

	const handleApprove = async () => {
		setLoading("approve");
		setError(null);
		try {
			const result = await approveJob(jobId, revision);
			// A page from another release gets no redrawn list with the answer.
			if (result.success) router.refresh();
			else setError(result.error || "Failed to approve job");
		} catch (error) {
			// The answer can be lost after the job was approved, so this never says it was not.
			setError(actionError(error, "Could not confirm the approval. Try again or reload."));
		}
		setLoading(null);
	};

	const handleReject = async () => {
		if (!rejectionReason.trim()) {
			setError("Please provide a rejection reason");
			return;
		}

		setLoading("reject");
		setError(null);
		try {
			const result = await rejectJob(jobId, rejectionReason, revision);
			if (result.success) {
				setShowRejectModal(false);
				setRejectionReason("");
				router.refresh();
			} else {
				setError(result.error || "Failed to reject job");
			}
		} catch (error) {
			setError(actionError(error, "Could not confirm the rejection. Try again or reload.", outOfDateText));
		}
		setLoading(null);
	};

	return (
		<>
			<div className="flex flex-col items-end gap-2">
				<div className="flex gap-3">
					<button
						onClick={handleApprove}
						disabled={loading !== null}
						className="px-4 py-2 bg-secondary text-secondary-foreground rounded-full hover:bg-secondary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
					>
						{loading === "approve" ? "Approving..." : "Approve"}
					</button>
					<button
						onClick={() => {
							setError(null);
							setShowRejectModal(true);
						}}
						disabled={loading !== null}
						className="px-4 py-2 bg-destructive text-destructive-foreground rounded-full hover:bg-destructive/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
					>
						Reject
					</button>
				</div>
				{error && !showRejectModal && (
					<p role="alert" className="w-0 min-w-full text-balance text-right text-sm text-red-700 dark:text-red-300 sm:w-auto">
						{error}
					</p>
				)}
			</div>

			{/* Rejection Modal */}
			{showRejectModal && (
				<div className="fixed inset-0 bg-background/50 flex items-center justify-center p-4 z-50">
					<div className="bg-card rounded-lg max-w-md w-full p-6">
						<h3 className="text-xl font-header mb-4 text-foreground">Reject Job Submission</h3>
						<p className="text-foreground mb-4">
							Please provide a reason for rejecting this job posting:
						</p>
						<textarea
							value={rejectionReason}
							onChange={e => setRejectionReason(e.target.value)}
							placeholder="e.g., Missing required information, inappropriate content..."
							rows={4}
							className="w-full px-4 py-2.5 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring mb-4"
						/>
						{error && (
							<div role="alert" className="mb-4 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-red-700 dark:text-red-300 text-sm">
								{error}
							</div>
						)}
						<div className="flex gap-3">
							<button
								onClick={() => {
									setShowRejectModal(false);
									setRejectionReason("");
									setError(null);
								}}
								disabled={loading !== null}
								className="flex-1 px-4 py-2 border border-border rounded-full hover:bg-muted transition-colors disabled:opacity-50"
							>
								Cancel
							</button>
							<button
								onClick={handleReject}
								disabled={loading !== null}
								className="flex-1 px-4 py-2 bg-destructive text-destructive-foreground rounded-full hover:bg-destructive/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
							>
								{loading === "reject"
									? "Rejecting..."
									: "Confirm Rejection"}
							</button>
						</div>
					</div>
				</div>
			)}
		</>
	);
}
