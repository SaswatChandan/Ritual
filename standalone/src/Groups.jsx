import React, { useRef, useState } from "react";
import {
  DndContext,
  useDraggable,
  useDroppable,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
  pointerWithin,
} from "@dnd-kit/core";
import { GripVertical, Plus, PencilLine, X, FolderPlus } from "lucide-react";
import "./groups.css";

const plan = [
  [
    "GATE 2027",
    [
      ["📚", "Study GATE concepts", "90 min"],
      ["📝", "Solve GATE PYQs", "15 questions"],
      ["🔄", "Revise previous topics", "30 min"],
      ["🧮", "Engineering Mathematics", "30 min"],
      ["🧠", "General Aptitude", "20 min"],
      ["❌", "Review mistakes", "15 min"],
      ["📒", "Prepare short notes", "15 min"],
    ],
  ],
  [
    "Health & Fitness",
    [
      ["🏋️", "Gym workout", "5 days/week", [0, 1, 2, 3, 4]],
      ["💧", "Drink water", "3 litres"],
      ["🥚", "Protein intake", "120 g"],
      ["💊", "Take creatine", "Daily"],
      ["😴", "Adequate sleep", "7–9 hours"],
    ],
  ],
  [
    "Discipline",
    [
      ["📵", "No mindless scrolling", "Daily"],
      ["📋", "Plan tomorrow", "5 min"],
    ],
  ],
  [
    "Weekly Targets",
    [
      ["🎯", "Full-length mock test", "Once/week", [5]],
      ["📊", "Analyse mock test", "Once/week", [6]],
      ["⏱️", "Subject-wise tests", "Twice/week", [1, 3]],
      ["🔄", "Weekly syllabus review", "Sunday", [6]],
    ],
  ],
];
export const initial = { id: "default", name: "My habits" };
export function ordered(items, groups) {
  return groups.flatMap((g) => items.filter((h) => h.group === g.id));
}
function Drag({ data, disabled, children, kind }) {
  const id = kind + data.id;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } =
    useDraggable({ id, data, disabled });
  const drop = useDroppable({ id, data });
  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        drop.setNodeRef(node);
      }}
      className={
        "dragline " +
        kind +
        (isDragging ? " moving" : drop.isOver ? " target" : "")
      }
    >
      <button
        disabled={disabled}
        ref={setActivatorNodeRef}
        className="grip"
        title={"Move " + data.name}
        {...attributes}
        {...listeners}
        aria-label={"Move " + data.name}
      >
        <GripVertical />
      </button>
      {children}
    </div>
  );
}
function keyboard(event, { context, currentCoordinates }) {
  const delta =
    event.code === "ArrowDown" ? 1 : event.code === "ArrowUp" ? -1 : 0;
  if (!delta) return;
  event.preventDefault();
  const nodes = context.droppableContainers
    .getEnabled()
    .filter(
      (n) =>
        context.active.id.startsWith("habit") || n.id.startsWith("heading"),
    )
    .sort((a, b) => a.rect.current.top - b.rect.current.top);
  const idx = nodes.findIndex(
    (n) => n.id === (context.over?.id || context.active.id),
  );
  const rect = nodes[idx + delta]?.rect.current;
  if (rect)
    return {
      x: currentCoordinates.x,
      y:
        currentCoordinates.y +
        rect.top +
        rect.height / 2 -
        context.collisionRect.top -
        context.collisionRect.height / 2,
    };
}
export function Groups({
  items,
  groups,
  rows,
  save,
  disabled,
  open,
  fresh,
  template,
  children,
  day,
}) {
  const [editing, setEditing] = useState(null),
    [title, setTitle] = useState(""),
    [all, show] = useState(false),
    [ghost, drag] = useState("");
  const dialog = useRef(null);
  const [deleting, confirmDelete] = useState(false);
  const affected = items.filter((h) => h.group === editing?.id);
  const checks = affected.reduce((n, h) => n + h.done.length, 0);
  function deleteGroup() {
    const remaining = groups.filter((g) => g.id !== editing.id);
    commit(
      items.filter((h) => h.group !== editing.id),
      remaining.length ? remaining : [initial],
    );
  }
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboard }),
  );
  const used = groups.some((g) => g.plan) || items.some((h) => h.plan);
  function form(g) {
    confirmDelete(false);
    setEditing(g);
    setTitle(g?.name || "");
    dialog.current.showModal();
  }
  function commit(next, heads) {
    dialog.current.close();
    save(ordered(next, heads), heads);
  }
  function install() {
    let next = template ? [] : [...items],
      heads =
        template ||
        (!items.length &&
          groups.length === 1 &&
          groups[0].name === initial.name)
          ? []
          : [...groups];
    for (const [name, tasks] of plan) {
      let group = heads.find(
        (g) => g.name.toLowerCase() === name.toLowerCase(),
      );
      if (!group) {
        group = { id: crypto.randomUUID(), name, plan: true };
        heads.push(group);
      }
      for (const [emoji, label, goal, days] of tasks) {
        const h = fresh(label);
        next.push({
          ...h,
          emoji,
          goal,
          days: days || h.days,
          group: group.id,
          plan: true,
        });
      }
    }
    show(true);
    commit(next, heads);
  }
  function finish({ active, over }) {
    drag("");
    if (!over || active.id === over.id || disabled) return;
    const src = active.data.current,
      to = over.data.current;
    if (active.id.startsWith("heading")) {
      const dest = to.group || to.id;
      const copy = groups.filter((g) => g.id !== src.id);
      copy.splice(
        groups.findIndex((g) => g.id === dest),
        0,
        src,
      );
      commit(items, copy);
    } else {
      const copy = items.filter((h) => h.id !== src.id);
      const group = to.group || to.id;
      let at = to.group
        ? items.findIndex((h) => h.id === to.id)
        : copy.findIndex((h) => h.group === group);
      if (at < 0) at = copy.length;
      copy.splice(at, 0, { ...src, group });
      commit(copy, groups);
    }
  }
  const invalid =
    !title.trim() ||
    groups.some(
      (g) =>
        g.id !== editing?.id &&
        g.name.toLowerCase() === title.trim().toLowerCase(),
    );
  return (
    <>
      <div className="groupTools">
        <button disabled={disabled} onClick={() => form(null)}>
          <FolderPlus />
          New heading
        </button>
        {!used && (
          <button disabled={disabled} onClick={() => form("plan")}>
            GATE 2027 plan
          </button>
        )}
        <button aria-pressed={all} onClick={() => show(!all)}>
          {all ? "Done" : "Organize"}
        </button>
      </div>
      {all && (
        <p className="help">
          All habits · Drag a handle to reorder. Drop on a heading to move a
          habit there. Changes save automatically.
        </p>
      )}
      <DndContext
        sensors={sensors}
        autoScroll={{
          threshold: { x: 0.03, y: 0.035 },
          acceleration: 4,
          interval: 12,
        }}
        collisionDetection={(args) => {
          const targets = args.droppableContainers.filter(
            (n) =>
              args.active.id.startsWith("habit") || n.id.startsWith("heading"),
          );
          if (args.pointerCoordinates) {
            const hit = pointerWithin(args)[0];
            if (!hit) return [];
            if (args.active.id.startsWith("habit")) return [hit];
            const node = args.droppableContainers.find((n) => n.id === hit.id);
            return [
              {
                id:
                  "heading" + (node.data.current.group || node.data.current.id),
              },
            ];
          }
          return closestCenter({ ...args, droppableContainers: targets });
        }}
        onDragStart={({ active }) => drag(active.data.current.name)}
        onDragCancel={() => drag("")}
        onDragEnd={finish}
      >
        {groups.map((g) => {
          const members = items.filter((h) => h.group === g.id),
            due = members.filter((h) => rows.includes(h)),
            visible = all ? members : due;
          return (
            <section className="habitGroup" key={g.id}>
              <Drag kind="heading" data={g} disabled={disabled}>
                <h3>
                  <button
                    disabled={disabled}
                    onClick={() => form(g)}
                    aria-label={"Edit heading " + g.name}
                  >
                    {g.name}
                    <PencilLine />
                  </button>
                </h3>
                <small>
                  {all
                    ? members.length
                    : due.filter((h) => h.done.includes(day)).length +
                      " / " +
                      due.length}
                </small>
                <button
                  disabled={disabled}
                  aria-label={"Add habit to " + g.name}
                  onClick={() => open(-1, g.id)}
                >
                  <Plus />
                </button>
              </Drag>
              {visible.map((h) => (
                <Drag kind="habit" disabled={disabled} data={h} key={h.id}>
                  {children(h, all)}
                </Drag>
              ))}
              {!visible.length && (
                <p className="help">
                  {members.length
                    ? "Nothing due on this date."
                    : "Drag a habit here or use + to add one."}
                </p>
              )}
            </section>
          );
        })}
        <DragOverlay dropAnimation={null}>
          {ghost ? <div className="floating">{ghost}</div> : null}
        </DragOverlay>
      </DndContext>
      <dialog
        ref={dialog}
        aria-label={editing === "plan" ? "GATE 2027 plan" : "Manage heading"}
      >
        <div className="heading">
          <h2>
            {deleting
              ? "Delete heading?"
              : editing === "plan"
                ? "GATE 2027 plan"
                : editing
                  ? "Edit heading"
                  : "New heading"}
          </h2>
          <button aria-label="Close" onClick={() => dialog.current.close()}>
            <X />
          </button>
        </div>
        {deleting ? (
          <div>
            <p
              role="alert"
              style={{ display: "block", overflowWrap: "anywhere" }}
            >
              This permanently deletes{" "}
              <strong style={{ display: "inline" }}>{editing.name}</strong>,
              including {affected.length}{" "}
              {affected.length === 1 ? "habit" : "habits"} and {checks}{" "}
              {checks === 1 ? "check-in" : "check-ins"} across all dates. This
              cannot be undone.
            </p>
            {groups.length === 1 && (
              <p>An empty “My habits” heading will remain.</p>
            )}
            <button
              autoFocus
              className="primary"
              onClick={() => confirmDelete(false)}
            >
              Cancel
            </button>
            <button className="exit" disabled={disabled} onClick={deleteGroup}>
              Delete permanently
            </button>
          </div>
        ) : editing === "plan" ? (
          <>
            <p>
              Add 18 habits across four headings.{" "}
              {template
                ? "This replaces the five unsaved starter suggestions."
                : "Your saved habits and history stay in place."}
            </p>
            {plan.map(([name, tasks]) => (
              <details key={name}>
                <summary>
                  {name} · {tasks.length}
                </summary>
                {tasks.map(([icon, label, goal]) => (
                  <p key={label}>
                    {icon} {label} — {goal}
                  </p>
                ))}
              </details>
            ))}
            <p>
              Gym on weekdays, mock on Saturday, analysis and review on Sunday,
              subject tests on Tuesday and Thursday. Edit any schedule after
              adding.
            </p>
            <button className="primary" disabled={disabled} onClick={install}>
              Add 18 habits
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (invalid) return;
              const name = title.trim();
              commit(
                items,
                editing
                  ? groups.map((g) =>
                      g.id === editing.id ? { ...g, name } : g,
                    )
                  : [...groups, { id: crypto.randomUUID(), name }],
              );
            }}
          >
            <label>
              Heading name
              <input
                autoFocus
                required
                maxLength={45}
                value={title}
                placeholder="e.g. Health & Fitness"
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            {title.trim() && invalid && (
              <p role="alert">This heading already exists.</p>
            )}
            {editing && groups.length > 1 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  const rest = groups.filter((g) => g.id !== editing.id);
                  commit(
                    items.map((h) =>
                      h.group === editing.id ? { ...h, group: rest[0].id } : h,
                    ),
                    rest,
                  );
                }}
              >
                Remove heading only
              </button>
            )}
            {editing && groups.length > 1 && (
              <p>
                Removing this heading moves its habits to{" "}
                {groups.find((g) => g.id !== editing.id).name}.
              </p>
            )}
            <button className="primary" disabled={disabled || invalid}>
              Save heading
            </button>
            {editing && (
              <button
                className="exit"
                type="button"
                disabled={disabled}
                onClick={() => confirmDelete(true)}
              >
                Delete heading and habits
              </button>
            )}
          </form>
        )}
      </dialog>
    </>
  );
}
