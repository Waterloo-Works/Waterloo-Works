"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { approveJob, rejectJob } from "@/app/actions/jobs";
import { actionError, outOfDateText } from "@/lib/actionError";
import { nearbyFocusTargets, restoreLostFocus } from "@/components/admin/closedJobFocus";

// --destructive is too light a red in the light theme for white text to reach 4.5:1.
const rejectColors = "bg-red-600 text-white hover:bg-red-700 dark:bg-destructive dark:text-destructive-foreground dark:hover:bg-destructive/90";

export default function ApprovalButtons({ jobId, revision }: { jobId: string; revision: string }) {
	const [loading, setLoading] = useState<"approve" | "reject" | null>(null);
	const [showRejectModal, setShowRejectModal] = useState(false);
	const [rejectionReason, setRejectionReason] = useState("");
	const [error, setError] = useState<string | null>(null);
	const router = useRouter();
	const reasonId = useId();
	const nearbyHeadings = useRef<HTMLElement[]>([]);

	// A decision takes this job off the page, and the button that had the focus with it. The dialog
	// can close before the new list is drawn, so this waits for the cleanup, which runs after.
	useEffect(() => () => {
		restoreLostFocus(nearbyHeadings.current, document.activeElement, document.body, element => element.focus());
	}, []);

	// Closest first: the jobs below this one, then the jobs above it, then the page's own heading.
	const noteNearbyHeadings = () => {
		const headings = [...document.querySelectorAll<HTMLElement>("main h1, main h3")];
		const own = headings.findIndex(heading => heading.id === `pending-${jobId}`);
		nearbyHeadings.current = nearbyFocusTargets(headings, own);
	};

	// This job stays listed, so it must not move the focus when a later decision redraws the list.
	const showFailure = (message: string) => {
		nearbyHeadings.current = [];
		setError(message);
	};

	const toggleRejectModal = (open: boolean) => {
		// A rejection already sent answers in this dialog, so Escape waits for it.
		if (loading !== null) return;
		setShowRejectModal(open);
		setRejectionReason("");
		setError(null);
	};

	const handleApprove = async () => {
		noteNearbyHeadings();
		setLoading("approve");
		setError(null);
		try {
			const result = await approveJob(jobId, revision);
			// A page from another release gets no redrawn list with the answer.
			if (result.success) router.refresh();
			else showFailure(result.error || "Failed to approve job");
		} catch (error) {
			// The answer can be lost after the job was approved, so this never says it was not.
			showFailure(actionError(error, "Could not confirm the approval. Try again or reload."));
		}
		setLoading(null);
	};

	const handleReject = async () => {
		if (loading !== null) return;
		if (!rejectionReason.trim()) {
			setError("Enter a reason");
			return;
		}

		noteNearbyHeadings();
		setLoading("reject");
		setError(null);
		try {
			const result = await rejectJob(jobId, rejectionReason, revision);
			if (result.success) {
				setShowRejectModal(false);
				setRejectionReason("");
				router.refresh();
			} else {
				showFailure(result.error || "Failed to reject job");
			}
		} catch (error) {
			showFailure(actionError(error, "Could not confirm the rejection. Try again or reload.", outOfDateText));
		}
		setLoading(null);
	};

	return (
		<Dialog.Root open={showRejectModal} onOpenChange={toggleRejectModal}>
			<div className="flex flex-col items-end gap-2">
				<div className="flex gap-3">
					<button
						onClick={handleApprove}
						disabled={loading !== null}
						className="px-4 py-2 bg-secondary text-secondary-foreground rounded-full hover:bg-secondary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
					>
						{loading === "approve" ? "Approving..." : "Approve"}
					</button>
					<Dialog.Trigger
						disabled={loading !== null}
						className={`px-4 py-2 rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium ${rejectColors}`}
					>
						Reject
					</Dialog.Trigger>
				</div>
				{error && !showRejectModal && (
					<p role="alert" className="w-0 min-w-full text-balance text-right text-sm text-red-700 dark:text-red-300 sm:w-auto">
						{error}
					</p>
				)}
			</div>

			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 bg-background/50 flex items-center justify-center p-4 z-50">
					{/* The portal leaves the listing's ph-no-capture card, and the reason is as private as the listing. */}
					<Dialog.Content
						aria-describedby={undefined}
						onInteractOutside={event => event.preventDefault()}
						className="ph-no-capture bg-card rounded-lg max-w-md w-full p-6"
					>
						<Dialog.Title className="text-xl font-header tracking-tight-02 mb-4 text-foreground">Reject job</Dialog.Title>
						<label htmlFor={reasonId} className="mb-1 block text-sm font-medium text-foreground">Reason</label>
						<textarea
							id={reasonId}
							value={rejectionReason}
							onChange={e => setRejectionReason(e.target.value)}
							rows={4}
							className="w-full px-4 py-2.5 border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring mb-4"
						/>
						{error && (
							<div role="alert" className="mb-4 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-red-700 dark:text-red-300 text-sm">
								{error}
							</div>
						)}
						<div className="flex gap-3">
							<Dialog.Close
								disabled={loading !== null}
								className="flex-1 px-4 py-2 border border-border rounded-full hover:bg-muted transition-colors disabled:opacity-50"
							>
								Cancel
							</Dialog.Close>
							{/* aria-disabled, because a disabled button drops the keyboard focus out of the dialog. */}
							<button
								type="button"
								onClick={handleReject}
								aria-disabled={loading !== null}
								className={`flex-1 px-4 py-2 rounded-full transition-colors aria-disabled:opacity-50 aria-disabled:cursor-not-allowed ${rejectColors}`}
							>
								{loading === "reject" ? "Rejecting..." : "Reject"}
							</button>
						</div>
					</Dialog.Content>
				</Dialog.Overlay>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
