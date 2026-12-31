"use server";

import { signOutSession } from "@/lib/auth/account";
import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { redirect } from "next/navigation";

export async function getCurrentUser() {
	try {
		const supabase = await createClient();
		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			return null;
		}

		const dbUser = await prisma.user.findUnique({
			where: { id: user.id },
		});

		return dbUser;
	} catch (error) {
		console.error("Error getting current user:", error);
		return null;
	}
}

export async function updateUserSource(source: string) {
	try {
		const supabase = await createClient();
		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			return { success: false, error: "Not authenticated" };
		}

		await prisma.user.upsert({
			where: { id: user.id },
			create: {
				id: user.id,
				email: user.email || "",
				fullName: user.user_metadata?.full_name || user.user_metadata?.name,
				source,
			},
			update: {
				source,
			},
		});

		return { success: true };
	} catch (error) {
		console.error("Error updating user source:", error);
		return { success: false, error: "Failed to update user source" };
	}
}

export async function signOut() {
  await signOutSession(await createClient(), "local");
  redirect("/");
}

export async function signOutEverywhere() {
  await signOutSession(await createClient(), "global");
  redirect("/");
}
