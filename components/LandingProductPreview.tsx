"use client";

import { useId, useState } from "react";
import {
  Check,
  ClipboardList,
  Hospital,
  Package,
  Pill,
  Plus,
  Stethoscope,
  Users,
  type LucideIcon,
} from "lucide-react";
import styles from "./LandingProductPreview.module.css";

type Workspace = "clinic" | "pharmacy" | "doctor";
type PreviewRow = {
  name: string;
  detail: string;
  status: string;
  tone: "mint" | "amber" | "neutral";
};

const WORKSPACES: {
  id: Workspace;
  label: string;
  Icon: LucideIcon;
  heading: string;
  metrics: { value: string; label: string }[];
  listTitle: string;
  listNote: string;
  rows: PreviewRow[];
  description: string;
}[] = [
  {
    id: "clinic",
    label: "Clinic",
    Icon: Hospital,
    heading: "A clearer view of your day.",
    metrics: [
      { value: "24", label: "Visits today" },
      { value: "6", label: "In the queue" },
      { value: "14", label: "Completed" },
    ],
    listTitle: "Patient flow",
    listNote: "Example visits",
    rows: [
      { name: "Patient 001", detail: "Consultation", status: "With doctor", tone: "mint" },
      { name: "Patient 002", detail: "Pharmacy", status: "To dispense", tone: "amber" },
      { name: "Patient 003", detail: "Reception", status: "Checked in", tone: "neutral" },
    ],
    description: "One connected journey, from reception to pharmacy.",
  },
  {
    id: "pharmacy",
    label: "Pharmacy",
    Icon: Pill,
    heading: "Keep your stock in sight.",
    metrics: [
      { value: "126", label: "Stock items" },
      { value: "8", label: "Low stock" },
      { value: "3", label: "Near expiry" },
    ],
    listTitle: "Stock overview",
    listNote: "Example inventory",
    rows: [
      { name: "Stock item 001", detail: "48 packs available", status: "In stock", tone: "mint" },
      { name: "Stock item 002", detail: "4 packs available", status: "Low stock", tone: "amber" },
      { name: "Stock item 003", detail: "Review batch dates", status: "Near expiry", tone: "amber" },
    ],
    description: "Bring dispensing, stock levels, and sales together.",
  },
  {
    id: "doctor",
    label: "Doctor",
    Icon: Stethoscope,
    heading: "Your next patient, in focus.",
    metrics: [
      { value: "6", label: "In the queue" },
      { value: "2", label: "In review" },
      { value: "9", label: "Completed" },
    ],
    listTitle: "Consultation queue",
    listNote: "Example visits",
    rows: [
      { name: "Patient 001", detail: "Consultation", status: "In progress", tone: "mint" },
      { name: "Patient 004", detail: "Consultation", status: "Waiting", tone: "amber" },
      { name: "Patient 006", detail: "Results review", status: "Waiting", tone: "neutral" },
    ],
    description: "Keep clinical notes, test orders, and prescriptions connected.",
  },
];

/** Illustrative public product preview. All records and totals are sample data. */
export function LandingProductPreview() {
  const [active, setActive] = useState<Workspace>("clinic");
  const panelId = useId();
  const workspace = WORKSPACES.find((item) => item.id === active)!;
  const RowIcon = active === "pharmacy" ? Package : active === "doctor" ? ClipboardList : Users;

  return (
    <div className={styles.preview}>
      <div className={styles.chrome}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true"><Plus size={18} strokeWidth={3} /></span>
          <span>Afya Point Medical Centre <span className={styles.workspaceWord}>workspace</span></span>
        </div>
        <span className={styles.sampleBadge}>Sample preview</span>
      </div>

      <div className={styles.body}>
        <div className={styles.switcher} role="group" aria-label="Choose a workspace to preview">
          {WORKSPACES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={active === id}
              aria-controls={panelId}
              onClick={() => setActive(id)}
              className={styles.switchButton}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div id={panelId} className={styles.panel} aria-live="polite">
          <h2 className={styles.heading}>{workspace.heading}</h2>

          <dl className={styles.metrics} aria-label="Illustrative sample totals">
            {workspace.metrics.map(({ value, label }, index) => (
              <div key={label} className={index === 0 ? styles.primaryMetric : styles.metric}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>

          <div className={styles.listHeading}>
            <h3>{workspace.listTitle}</h3>
            <span>{workspace.listNote}</span>
          </div>

          <ul className={styles.rows} aria-label={workspace.listTitle}>
            {workspace.rows.map((row) => (
              <li key={row.name} className={styles.row}>
                <span className={styles.rowIcon} aria-hidden="true"><RowIcon size={17} /></span>
                <div className={styles.rowCopy}>
                  <span className={styles.rowName}>{row.name}</span>
                  <span className={styles.rowDetail}>{row.detail}</span>
                </div>
                <span className={`${styles.status} ${styles[row.tone]}`}>{row.status}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.footer}>
        <span className={styles.footerIcon} aria-hidden="true"><Check size={15} strokeWidth={2.5} /></span>
        <p>{workspace.description}</p>
      </div>
    </div>
  );
}
