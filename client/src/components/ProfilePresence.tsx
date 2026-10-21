import type { DepartmentHeadPresence } from "../types/adviserAssignment";

/** Profile value with the person's online status on the far right, as on the mobile profile. */
export function PresenceValue({ name, online }: { name: string; online?: boolean }) {
  const label = online === undefined ? "Status unavailable" : online ? "Online" : "Offline";
  return <dd className="profile-presence-value">
    <span>{name}</span>
    <span className={"profile-presence" + (online ? " profile-presence-online" : "")} aria-label={name + ": " + label}>
      <span className="profile-presence-dot" aria-hidden="true" />{label}
    </span>
  </dd>;
}

/** One Department Head row per active head, or why none is shown. */
export function DepartmentHeadRows({ heads }: { heads?: DepartmentHeadPresence[] }) {
  if (!heads?.length) return <div><dt>Department Head</dt><dd>{heads ? "Not assigned to your department" : "Not available"}</dd></div>;
  return <>{heads.map(head => <div key={head.id}><dt>Department Head</dt><PresenceValue name={head.name} online={head.online} /></div>)}</>;
}
