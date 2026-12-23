import { Checkbox } from "@/components/ui/checkbox";
import type { Access } from "@/lib/api/teams";

export type AccessMap= Record<string, Access>;

const COLUMNS: { key: keyof Access; label: string; hint: string }[]= [
  { key: "git_stats", label: "Git stats", hint: "Team activity and repository hygiene" },
  { key: "threats", label: "DFD and threats", hint: "Diagram, STRIDE and LINDDUN" },
];

export const NO_ACCESS: Access= { git_stats: false, threats: false };

export function setColumn(rows: { id: string }[], value: AccessMap, key: keyof Access, allowed: boolean): AccessMap {
  return { ...value, ...Object.fromEntries(rows.map(({ id }) => [id, { ...(value[id] ?? NO_ACCESS), [key]: allowed }])) };
}

type Props= { subject: "repository" | "member"; rows: { id: string; label: string }[]; value: AccessMap; onChange: (value: AccessMap) => void };

const HEADINGS= {
  repository: { one: "Repository", all: "All repositories" },
  member: { one: "Member", all: "All members" },
};

export function PermissionTable({ subject, rows, value, onChange }: Props) {
  const { one, all }= HEADINGS[subject];
  return (
    <table className="permission-table">
      <thead>
        <tr>
          <th scope="col">{one}</th>
          {COLUMNS.map(({ key, label, hint }) => <th scope="col" key={key}>{label}<small>{hint}</small></th>)}
        </tr>
      </thead>
      {rows.length > 1 && (
        <tbody className="permission-all">
          <tr>
            <th scope="row">{all}</th>
            {COLUMNS.map(({ key, label }) => {
              const chosen= rows.filter(({ id }) => value[id]?.[key]).length;
              return (
                <td key={key}>
                  <label>
                    <Checkbox
                      aria-label={`${label} for ${all.toLowerCase()}`}
                      checked={chosen === rows.length ? true : chosen > 0 ? "indeterminate" : false}
                      onCheckedChange={(checked) => onChange(setColumn(rows, value, key, checked === true))}
                    />
                  </label>
                </td>
              );
            })}
          </tr>
        </tbody>
      )}
      <tbody>
        {rows.map(({ id, label: row }) => (
          <tr key={id}>
            <th scope="row">{row}</th>
            {COLUMNS.map(({ key, label }) => (
              <td key={key}>
                <label>
                  <Checkbox
                    aria-label={`${label} for ${row}`}
                    checked={value[id]?.[key] ?? false}
                    onCheckedChange={(checked) => onChange({ ...value, [id]: { ...(value[id] ?? NO_ACCESS), [key]: checked === true } })}
                  />
                </label>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
