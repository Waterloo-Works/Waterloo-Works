import JobForm from "@/components/JobForm";

export default function PostJobForm({ attachmentsOffered }: { attachmentsOffered: boolean }) {
	return <JobForm mode="create" attachmentsOffered={attachmentsOffered} />;
}
