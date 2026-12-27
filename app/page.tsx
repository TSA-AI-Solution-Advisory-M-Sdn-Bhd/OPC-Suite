import { redirect } from "next/navigation";

// No marketing landing page: the root sends people straight into the app.
// Signed-out visitors are bounced to /login by middleware.
export default function Home() {
  redirect("/dashboard");
}
