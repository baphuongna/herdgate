"use client";

import { useState } from "react";
import { TaskBoard, type Task, type TaskLabel, type TaskPerson, type TaskStatus } from ".";
import "./demo.css";

const statuses: TaskStatus[] = [{ id: "todo", label: "Todo" }, { id: "review", label: "In review" }, { id: "progress", label: "In progress" }, { id: "done", label: "Done" }];
const labels: TaskLabel[] = [{ id: "website", label: "Website", color: "#92959d" }, { id: "feature", label: "Feature", color: "#b27bec" }, { id: "billing", label: "Billing", color: "#6d9be7" }, { id: "bug", label: "Bug", color: "#e38b9e" }, { id: "mobile", label: "Mobile", color: "#db9f5b" }];
const people: TaskPerson[] = [{ id: "mara", name: "Mara Lindqvist" }, { id: "theo", name: "Theo Brandt" }, { id: "sofia", name: "Sofia Marin" }, { id: "lena", name: "Lena Hart" }, { id: "jonas", name: "Jonas Weber" }];
const initialTasks: Task[] = [
  { key: "NW-214", title: "Add the launch banner to the marketing site", status: "todo", priority: 4, labels: ["website", "feature"], assignee: "mara", estimate: "M", created: "Oct 2" },
  { key: "NW-209", title: "Currency rounding in annual invoices", status: "todo", priority: 1, labels: ["billing", "bug"], assignee: "theo", created: "Sep 28", dueIn: "2d" },
  { key: "NW-197", title: "Follow up with the beta customers about pricing", status: "todo", priority: 2, labels: [], assignee: "sofia", created: "Sep 24", subtasks: "2/4" },
  { key: "NW-221", title: "Review the onboarding copy for the new plans", status: "review", priority: 2, labels: ["website"], assignee: "lena", created: "Oct 2", dueIn: "1d" },
  { key: "NW-205", title: "Add usage limits to the plan comparison table", status: "review", priority: 2, labels: ["website", "feature"], assignee: "jonas", estimate: "L", created: "Sep 27" },
  { key: "NW-188", title: "Push notification opt-in on iOS", status: "review", priority: 0, labels: ["mobile"], assignee: "mara", created: "Sep 21", pullRequest: "#412" },
  { key: "NW-230", title: "Export guide for the help center", status: "progress", priority: 1, labels: ["website"], assignee: "jonas", created: "Sep 30" },
  { key: "NW-201", title: "Proration when teams add seats mid-month", status: "progress", priority: 3, labels: ["billing"], assignee: "theo", created: "Sep 23", dueIn: "4d" },
  { key: "NW-176", title: "Offline mode for the task list", status: "progress", priority: 4, labels: ["mobile", "feature"], assignee: "mara", estimate: "XL", created: "Sep 16", pullRequest: "#398" },
  { key: "NW-160", title: "Dark mode for the dashboard", status: "done", priority: 1, labels: ["website", "feature"], assignee: "lena", created: "Sep 12" },
  { key: "NW-171", title: "Fix crash when uploading large avatars", status: "done", priority: 3, labels: ["mobile", "bug"], assignee: "jonas", created: "Sep 15" },
];

export default function TaskBoardDemo() {
  const [tasks, setTasks] = useState(initialTasks);
  return <div className="task-board-demo"><TaskBoard tasks={tasks} statuses={statuses} labels={labels} people={people} path={["Northwind", "Launch", "Sprint 12"]} onChange={setTasks} /></div>;
}
