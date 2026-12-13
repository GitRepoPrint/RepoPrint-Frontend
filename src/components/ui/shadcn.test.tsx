import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("Button", () => {
  it("is the app's 40px, 8px-radius, bold button, in the accent color by default", () => {
    const out = html(<Button>Save</Button>);
    expect(out).toContain('data-slot="button"');
    for (const token of ["h-10", "rounded-lg", "font-bold", "bg-primary", "text-primary-foreground"]) expect(out).toContain(token);
  });

  it("has outline, destructive and ghost variants and an icon size", () => {
    expect(html(<Button variant="outline">x</Button>)).toContain("border-border");
    expect(html(<Button variant="destructive">x</Button>)).toContain("bg-destructive");
    expect(html(<Button variant="ghost">x</Button>)).toContain("hover:bg-accent");
    expect(html(<Button size="icon">x</Button>)).toContain("size-10");
  });

  it("can render as another element and keeps the disabled state", () => {
    const link = html(<Button asChild><a href="/x">Open</a></Button>);
    expect(link).toMatch(/^<a [^>]*href="\/x"/);
    expect(link).toContain("bg-primary");
    expect(html(<Button disabled>x</Button>)).toContain("disabled");
  });

  it("lets a caller's class override a default one", () => {
    expect(html(<Button className="h-8">x</Button>)).toContain("h-8");
    expect(html(<Button className="h-8">x</Button>)).not.toContain("h-10");
  });
});

describe("Card", () => {
  it("uses the surface color, the border color and the 10px-ish radius", () => {
    const out = html(
      <Card>
        <CardHeader><CardTitle>Title</CardTitle><CardDescription>Desc</CardDescription></CardHeader>
        <CardContent>Body</CardContent>
        <CardFooter>Foot</CardFooter>
      </Card>,
    );
    for (const token of ["bg-card", "text-card-foreground", "border-border", "rounded-xl"]) expect(out).toContain(token);
    for (const slot of ["card", "card-header", "card-title", "card-description", "card-content", "card-footer"]) expect(out).toContain(`data-slot="${slot}"`);
  });
});

describe("Table", () => {
  it("scrolls sideways on its own and styles headers like the app's list headers (mono, uppercase)", () => {
    const out = html(
      <Table>
        <TableHeader><TableRow><TableHead>Date</TableHead></TableRow></TableHeader>
        <TableBody><TableRow><TableCell>Today</TableCell></TableRow></TableBody>
      </Table>,
    );
    expect(out).toContain('data-slot="table-container"');
    expect(out).toContain("overflow-x-auto");
    for (const token of ["font-mono", "uppercase", "tracking-"]) expect(out).toContain(token);
    expect(out).toContain("hover:bg-muted/50");
    expect(out).toContain("<th");
    expect(out).toContain("<td");
  });
});

describe("AlertDialog", () => {
  it("renders nothing but its trigger while closed", () => {
    const alert = html(
      <AlertDialog>
        <AlertDialogTrigger asChild><Button>Delete</Button></AlertDialogTrigger>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>T</AlertDialogTitle><AlertDialogDescription>D</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>No</AlertDialogCancel><AlertDialogAction>Yes</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>,
    );
    expect(alert).toContain("Delete");
    expect(alert).toContain('aria-haspopup="dialog"');
    expect(alert).toContain('aria-expanded="false"');
    expect(alert).not.toContain("Yes");
  });
});

describe("Badge critical", () => {
  it("is a solid destructive pill, stronger than the high (tinted) variant", () => {
    const critical = html(<Badge variant="critical">Critical</Badge>);
    expect(critical).toContain('data-slot="badge"');
    for (const token of ["bg-destructive", "text-destructive-foreground", "border-transparent"]) expect(critical).toContain(token);
    expect(critical).not.toContain("bg-destructive-soft");
    expect(html(<Badge variant="high">High</Badge>)).toContain("bg-destructive-soft");
  });
});

describe("Alert", () => {
  it("is a role=note box with the border and surface tokens of the default variant", () => {
    const out = html(
      <Alert>
        <svg aria-hidden="true" />
        <div>
          <AlertTitle>Heads up</AlertTitle>
          <AlertDescription>Body</AlertDescription>
        </div>
      </Alert>,
    );
    expect(out).toContain('data-slot="alert"');
    expect(out).toMatch(/^<div [^>]*role="note"/);
    for (const token of ["flex", "gap-3", "border-border", "bg-muted", "text-foreground", "size-4"]) expect(out).toContain(token);
    expect(out).toContain("<svg");
    expect(out).toContain('data-slot="alert-title"');
    expect(out).toContain('data-slot="alert-description"');
    expect(out).toContain("text-muted-foreground");
  });

  it("has a warn variant in the app's warning colors", () => {
    const out = html(<Alert variant="warn">Careful</Alert>);
    for (const token of ["border-warn/30", "bg-warn-soft", "text-warn"]) expect(out).toContain(token);
    expect(out).not.toContain("bg-muted");
  });
});
