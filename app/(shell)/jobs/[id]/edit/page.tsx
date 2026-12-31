import { createClient } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getJobById } from "@/app/actions/jobs";
import JobForm from "@/components/JobForm";
import { filesOffered, visibleAttachments } from "@/lib/postings/attachments";

export const metadata = { title: "Edit job | Waterloo.app" };

export default async function EditJobPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const supabase = await createClient();
	const {
		data: { user },
	} = await supabase.auth.getUser();

	if (!user) {
		redirect("/login");
	}

	const job = await getJobById(id);

	if (!job) {
		redirect("/my-jobs");
	}

    return (
        <JobForm
            mode="edit"
            attachmentsOffered={filesOffered(process.env.SUPABASE_SECRET_KEY)}
            initialData={{
                id: job.id,
                company: job.company,
                companyUrl: job.companyUrl || undefined,
                position: job.position,
                contact: job.contact,
                contactUrl: job.contactUrl || undefined,
                location: job.location,
                employmentType: job.employmentType,
                salaryMin: job.salaryMin,
                salaryMax: job.salaryMax,
                cash: job.cash,
                equity: job.equity,
                notes: job.notes || undefined,
                revision: job.updatedAt.toISOString(),
                attachments: visibleAttachments(job.attachments, process.env.SUPABASE_SECRET_KEY),
            }}
        />
    );
}
