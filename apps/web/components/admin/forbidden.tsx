import Link from "next/link";
import { button } from "@/components/ui";
import { Card } from "./ui";

/** Shown when the signed-in admin's role lacks the permission a screen needs. */
export function Forbidden({ permission }: { permission: string }) {
  return (
    <Card title="No access" description={`This area needs the "${permission}" permission, which your role does not have.`}>
      <Link href="/admin" className={button("outline", "sm")}>
        Back to the dashboard
      </Link>
    </Card>
  );
}
