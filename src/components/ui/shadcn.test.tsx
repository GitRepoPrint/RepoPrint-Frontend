import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

describe("Badge", () => {
  it("is a pill with soft status variants matching the app's chips", () => {
    expect(html(<Badge>x</Badge>)).toContain("rounded-full");
    expect(html(<Badge variant="good">x</Badge>)).toContain("bg-good-soft");
    expect(html(<Badge variant="warn">x</Badge>)).toContain("text-warn");
    expect(html(<Badge variant="info">x</Badge>)).toContain("bg-info-soft");
    expect(html(<Badge variant="destructive">x</Badge>)).toContain("text-destructive");
    expect(html(<Badge variant="outline">x</Badge>)).toContain("border-border");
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

describe("Tabs", () => {
  it("renders an accessible tab list with the selected tab marked", () => {
    const out = html(
      <Tabs defaultValue="a">
        <TabsList><TabsTrigger value="a">A</TabsTrigger><TabsTrigger value="b">B</TabsTrigger></TabsList>
        <TabsContent value="a">First</TabsContent>
        <TabsContent value="b">Second</TabsContent>
      </Tabs>,
    );
    expect(out).toContain('role="tablist"');
    expect(out.match(/role="tab"/g)).toHaveLength(2);
    expect(out).toMatch(/aria-selected="true"[^>]*data-state="active"[^>]*>A</);
    expect(out).toContain("First");
    expect(out).not.toContain("Second");
  });
});

describe("Checkbox and Label", () => {
  it("renders a labelled checkbox that reflects its state", () => {
    const out = html(<div><Checkbox id="dfd" defaultChecked /><Label htmlFor="dfd">DFD</Label></div>);
    expect(out).toContain('role="checkbox"');
    expect(out).toContain('aria-checked="true"');
    expect(out).toContain('for="dfd"');
    expect(html(<Checkbox />)).toContain('aria-checked="false"');
    expect(html(<Checkbox disabled />)).toContain("disabled");
  });
});

describe("Dialogs", () => {
  it("render nothing but their trigger while closed", () => {
    const dialog = html(
      <Dialog>
        <DialogTrigger asChild><Button>Open</Button></DialogTrigger>
        <DialogContent><DialogHeader><DialogTitle>T</DialogTitle><DialogDescription>D</DialogDescription></DialogHeader><DialogFooter>F</DialogFooter></DialogContent>
      </Dialog>,
    );
    expect(dialog).toContain("Open");
    expect(dialog).not.toContain("DialogTitle");
    expect(dialog).toContain('aria-haspopup="dialog"');
    const alert = html(
      <AlertDialog>
        <AlertDialogTrigger asChild><Button>Delete</Button></AlertDialogTrigger>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>T</AlertDialogTitle><AlertDialogDescription>D</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>No</AlertDialogCancel><AlertDialogAction>Yes</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>,
    );
    expect(alert).toContain("Delete");
    expect(alert).toContain('aria-expanded="false"');
  });
});
