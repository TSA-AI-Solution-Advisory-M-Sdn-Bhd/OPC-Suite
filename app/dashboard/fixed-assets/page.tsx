import { redirect } from "next/navigation";

export default function FixedAssetsPage() {
  redirect("/dashboard/accounting?tab=fixed-assets");
}
