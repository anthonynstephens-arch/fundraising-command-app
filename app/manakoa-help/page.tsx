import Inbox from "@/components/HelpInbox";
import LoginForm from "@/components/LoginForm";
import { canReadActivity } from "@/lib/activity/owner";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Manakoa Help",
  manifest: "/manakoa-help.webmanifest",
  appleWebApp: { capable: true, title: "Manakoa Help" },
};
export default async function Page() {
  if (!(await canReadActivity())) return <LoginForm helpOwner />;
  return (
    <main
      style={{
        maxWidth: 680,
        margin: "0 auto",
        padding: "24px 18px",
        overflowWrap: "anywhere",
        lineHeight: 1.55,
      }}
    >
      <Inbox />
    </main>
  );
}
