import { RouteSkeleton } from "@/components/PageSkeletons";

// Going from one page in this folder to another happens below the shell's own loading view, so this
// level needs one too to show anything while the next page loads.
export default function Loading() {
  return <RouteSkeleton />;
}
