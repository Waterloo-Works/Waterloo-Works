import Link from "next/link";
import { Button } from "@/components/ui/button";
import { authErrorMessage } from "@/lib/auth/errorMessage";

export default async function AuthCodeError({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
	const { error } = await searchParams;

	return (
		<div className="min-h-screen flex items-center justify-center bg-background">
			<div className="max-w-md w-full space-y-8 p-8 bg-card rounded-xl shadow-lg">
				<div>
					<h2 className="text-center font-header text-h3 tracking-tight-02 text-foreground">
						Couldn&apos;t sign you in
					</h2>
					<p className="mt-2 text-center text-sm text-muted-foreground">
						{authErrorMessage(error)}
					</p>
				</div>
				<Button asChild className="w-full">
					<Link href="/login">Back to sign in</Link>
				</Button>
			</div>
		</div>
	);
}
