import { notFound } from "next/navigation";
import { canReadActivity } from "@/lib/activity/owner";
import Inbox from "@/components/HelpInbox";
export const metadata = {
  title: "Manakoa Help",
  manifest: "/manakoa-help.webmanifest",
  appleWebApp: { capable: true, title: "Manakoa Help" },
};
export default async function Page() {
  if (!(await canReadActivity())) notFound();
  return <Inbox />;
}
