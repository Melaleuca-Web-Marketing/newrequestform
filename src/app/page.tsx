import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Plus } from "lucide-react";

export default function Home() {
  return (
    <main>
      <div className="flex justify-between px-4">
        <div>
          <h2 className="text-3xl font-bold">Dashboard</h2>
          <p>Search requests or start a new one.</p>
        </div>
        <Button asChild className="bg-primaryCol text-white">
          <Link href="/workRequest/new">
            <Plus />
            New Work Request
          </Link>
        </Button>
      </div>
    </main>
  );
}
