import type { RequestTrace } from "@/lib/api/types";

function target(request: RequestTrace): string {
  const query= new URLSearchParams(request.query).toString();
  return `${request.method} ${request.path}${query ? `?${query}` : ""}`;
}

export function RequestLog({ requests, via }: { requests: RequestTrace[]; via: string }) {
  if (process.env.NODE_ENV !== "development") return null;
  return (
    <section className="report-panel request-log print:hidden" aria-labelledby="request-log-title">
      <div className="report-panel-heading">
        <div>
          <span className="section-kicker">DEVELOPMENT ONLY</span>
          <h3 id="request-log-title">{requests.length} {requests.length=== 1 ? "request" : "requests"} to GitHub, {via}</h3>
        </div>
      </div>
      <table className="score-table">
        <thead>
          <tr><th scope="col">Request</th><th scope="col">Status</th><th scope="col">What it gives</th></tr>
        </thead>
        <tbody>
          {requests.map((request, index) => (
            <tr key={index}>
              <td>{target(request)}</td>
              <td>{request.status}</td>
              <td>{request.why}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
