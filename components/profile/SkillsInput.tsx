"use client";

import { useEffect, useId, useRef, useState, KeyboardEvent } from "react";
import { ignoreHeldEnter } from "@/lib/nearbyFocus";
import { addEntry } from "@/lib/profile/editor";

interface SkillsInputProps {
	skills: string[];
	onChange: (skills: string[]) => void;
	label?: string;
	maxSkills?: number;
	name: string;
	maxLength: number;
	error?: string;
}

export function SkillsInput({
	skills,
	onChange,
	label = "Skills",
	maxSkills,
	name,
	maxLength,
	error,
}: SkillsInputProps) {
	const [inputValue, setInputValue] = useState("");
	const [said, setSaid] = useState("");
	const inputId = useId();
	const input = useRef<HTMLInputElement>(null);
	const chips = useRef<HTMLDivElement>(null);
	// The chip to focus once a press here has redrawn the list. A list changed from elsewhere moves nothing.
	const nextChip = useRef<number | null>(null);

	useEffect(() => {
		if (nextChip.current === null) return;
		(chips.current?.querySelectorAll("button")[nextChip.current] ?? input.current)?.focus();
		nextChip.current = null;
	}, [skills]);

	const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter") {
			e.preventDefault();
			// Removing the last chip brings the focus here, and a key still held down must not add words typed earlier.
			if (!e.repeat) addSkill();
		}
	};

	const addSkill = () => {
		if (!maxSkills || skills.length < maxSkills) {
			const added = addEntry(skills, inputValue);
			onChange(added);
			const value = inputValue.trim();
			if (value) setSaid(value + (added === skills ? " is already added" : " added"));
			// The last chip allowed closes the box, so that chip takes the focus instead.
			if (added.length === maxSkills) nextChip.current = skills.length;
			else input.current?.focus();
		}
		setInputValue("");
	};

	const removeSkill = (skillToRemove: string) => {
		nextChip.current = skills.indexOf(skillToRemove);
		setSaid(`${skillToRemove} removed`);
		onChange(skills.filter((s) => s !== skillToRemove));
	};

	return (
		<div className="space-y-2">
			{label && (
				<label htmlFor={inputId} className="block text-sm font-medium text-foreground">
					{label}
					{maxSkills && (
						<span className="ml-2 text-xs text-muted-foreground">
							{skills.length}/{maxSkills}
						</span>
					)}
				</label>
			)}

			{/* Skills Display */}
			{skills.length > 0 && (
				<div ref={chips} className="flex flex-wrap gap-2 rounded-lg border border-border bg-background p-3">
					{skills.map((skill) => (
						<span
							key={skill}
							className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground [overflow-wrap:anywhere] max-lg:py-0 max-lg:pr-0 max-lg:text-sm"
						>
							{skill}
							<button
								type="button"
								onClick={() => removeSkill(skill)}
								onKeyDown={ignoreHeldEnter}
								className="ml-1 hover:text-primary-foreground/70 max-lg:relative max-lg:ml-0 max-lg:grid max-lg:size-9 max-lg:shrink-0 max-lg:place-items-center max-lg:before:absolute max-lg:before:-inset-1"
								aria-label={`Remove ${skill}`}
							>
								<svg
									className="h-3 w-3"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={3}
										d="M6 18L18 6M6 6l12 12"
									/>
								</svg>
							</button>
						</span>
					))}
				</div>
			)}

			{/* Input Field */}
			<div className="flex gap-2">
				<input
					ref={input}
					id={inputId}
					type="text"
					name={name}
					maxLength={maxLength}
					value={inputValue}
					onChange={(e) => {
						setInputValue(e.target.value);
						// The same words are only read out again if they have left the page.
						setSaid("");
					}}
					onKeyDown={handleKeyDown}
					disabled={maxSkills ? skills.length >= maxSkills : false}
					aria-invalid={error ? true : undefined}
					// VoiceOver can skip a status line that changes as the focus enters a text box, so the box is described by it too.
					aria-describedby={error ? `${inputId}-said ${inputId}-error` : `${inputId}-said`}
					className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring disabled:bg-muted disabled:cursor-not-allowed"
				/>
				<button
					type="button"
					onClick={addSkill}
					disabled={
						!inputValue.trim() || (maxSkills ? skills.length >= maxSkills : false)
					}
					className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
				>
					Add
				</button>
			</div>
			<p id={`${inputId}-said`} role="status" className="sr-only">{said}</p>
			{error && <p id={`${inputId}-error`} className="mt-1.5 break-words text-sm text-red-700 dark:text-red-300">{error}</p>}
		</div>
	);
}
