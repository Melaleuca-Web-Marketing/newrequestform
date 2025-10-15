"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { WorkRequest } from "@prisma/client";

export default function WorkRequestPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<WorkRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    const fetchData = async () => {
      try {
        const res = await fetch(`/api/workRequest/${id}`);
        if (!res.ok) throw new Error("Failed to fetch");
        const json = await res.json();
        setData(json);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  if (loading) return <p className="text-center">Loading...</p>;
  if (error) return <p className="text-center">Error: {error}</p>;
  if (!data) return <p className="text-center">No work request found.</p>;

  return (
    <main>
      <div className="px-4 max-w-350 mx-auto">
        <Card className="px-6">
          <h2 className="font-bold text-2xl">Request Details</h2>
          <div className="grid grid-cols-3 gap-4">
            <DataCard title="Requester" content={data.requesterName ?? ""} />
            <DataCard title="Email" content={data.requesterEmail ?? ""} />
            <DataCard
              title="Due Date"
              content={data.dueDate?.toString() ?? ""}
            />
            <DataCard
              title="Created"
              content={data.createdAt?.toString() ?? ""}
            />
            <DataCard
              title="ADO Work Request #"
              content={data.adoRequest ?? ""}
            />
            <DataCard title="User Story #" content={data.userStory ?? ""} />
          </div>
        </Card>
      </div>
    </main>
  );
}

type DataCardProps = {
  title: string;
  content: string;
};

function DataCard({ title, content }: DataCardProps) {
  return (
    <Card className="gap-0 px-4 py-2">
      <h2 className="font-bold">{title}</h2>
      <h3>{content}</h3>
    </Card>
  );
}
