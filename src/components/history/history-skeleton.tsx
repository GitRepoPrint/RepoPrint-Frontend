"use client";

// O desenho da página do histórico enquanto os dados não chegam. O título é o texto verdadeiro; só o que depende de dados cintila.
import { useParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { repoFromSlug } from "@/lib/api/repositories";

export function HistoryBodySkeleton({ rows= 4 }: { rows?: number }) {
  return (
    <>
      <span className="sr-only" role="status">Loading the history</span>
      <div className="mt-8 flex gap-6 border-b border-border pb-3">
        <Skeleton width={70} height={16} />
        <Skeleton width={150} height={16} />
        <Skeleton width={130} height={16} />
      </div>
      <Card className="mt-4 gap-0 overflow-hidden py-0">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-6 border-b border-border px-6 py-4 last:border-b-0">
            <Skeleton width={150} height={14} />
            <Skeleton width={110} height={22} />
            <Skeleton width={90} height={14} />
            <Skeleton width="30%" height={14} />
          </div>
        ))}
      </Card>
    </>
  );
}

export function HistorySkeleton() {
  const { repoId }= useParams<{ repoId: string }>();
  const name= repoFromSlug(repoId ?? "");
  return (
    <main className="repositories-main" aria-busy="true">
      <div className="repositories-intro">
        <div>
          <h1>Analysis history</h1>
          {name ? <p>{name}</p> : <Skeleton width={180} height={16} />}
        </div>
        <Skeleton width={150} height={40} />
      </div>
      <HistoryBodySkeleton />
    </main>
  );
}
