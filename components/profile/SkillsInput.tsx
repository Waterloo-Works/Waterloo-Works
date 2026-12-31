"use client";

import { useId, useState, KeyboardEvent } from "react";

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
	const inputId = useId();

	const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter") {
			e.preventDefault();
			addSkill();
		}
	};

	const addSkill = () => {
		const trimmed = inputValue.trim();

		if (!trimmed) return;

		// Check if skill already exists (case-insensitive)
		if (skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
			setInputValue("");
			return;
		}

		// Check max skills limit
		if (maxSkills && skills.length >= maxSkills) {
			setInputValue("");
			return;
		}

		onChange([...skills, trimmed]);
		setInputValue("");
	};

	const removeSkill = (skillToRemove: string) => {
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
				<div className="flex flex-wrap gap-2 rounded-lg border border-border bg-background p-3">
					{skills.map((skill) => (
						<span
							key={skill}
							className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
						>
							{skill}
							<button
								type="button"
								onClick={() => removeSkill(skill)}
								className="ml-1 hover:text-primary-foreground/70"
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
					id={inputId}
					type="text"
					name={name}
					maxLength={maxLength}
					value={inputValue}
					onChange={(e) => setInputValue(e.target.value)}
					onKeyDown={handleKeyDown}
					disabled={maxSkills ? skills.length >= maxSkills : false}
					aria-invalid={error ? true : undefined}
					aria-describedby={error ? `${inputId}-error` : undefined}
					className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring disabled:bg-muted disabled:cursor-not-allowed"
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
			{error && <p id={`${inputId}-error`} className="mt-1.5 break-words text-sm text-red-700 dark:text-red-300">{error}</p>}
		</div>
	);
}
